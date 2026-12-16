'use strict';

const VALID_FORM_STATUSES = new Set(['active', 'draft', 'closed']);
const VALID_QUESTION_TYPES = new Set(['short_text', 'paragraph', 'radio', 'checkbox', 'scale']);
const FORM_SUBMIT_RATE_WINDOW_MS = 15 * 60 * 1000;
const FORM_SUBMIT_RATE_LIMIT = 25;
const FORM_SUBMIT_MAX_IP_KEYS = 2048;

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

function normalizeSlug(raw) {
    if (typeof raw !== 'string') return null;
    const cleaned = raw
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');
    if (!cleaned || cleaned.length < 2 || cleaned.length > 100) return null;
    return cleaned;
}

function isValidSlugParam(raw) {
    return typeof raw === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/i.test(raw.trim());
}

function safeParseJson(text, fallback = null) {
    if (typeof text !== 'string') return fallback;
    try {
        return JSON.parse(text);
    } catch {
        return fallback;
    }
}

function normalizeOption(opt) {
    if (typeof opt === 'string') {
        const trimmed = opt.trim();
        return trimmed ? { value: trimmed, label: trimmed, nextSection: null } : null;
    }
    if (opt && typeof opt === 'object') {
        const value = typeof opt.value === 'string' && opt.value.trim()
            ? opt.value.trim()
            : typeof opt.label === 'string' && opt.label.trim()
                ? opt.label.trim()
                : '';
        if (!value) return null;
        const label = typeof opt.label === 'string' && opt.label.trim() ? opt.label.trim() : value;
        const nextSection = typeof opt.nextSection === 'string' && opt.nextSection.trim()
            ? opt.nextSection.trim()
            : null;
        return { value, label, nextSection };
    }
    return null;
}

function validateAndNormalizeSchema(rawSchema) {
    const schema = typeof rawSchema === 'string' ? safeParseJson(rawSchema, null) : rawSchema;
    if (!schema || typeof schema !== 'object' || !Array.isArray(schema.sections) || schema.sections.length === 0) {
        return { error: 'Form schema must include at least one section.' };
    }
    if (schema.sections.length > 30) {
        return { error: 'Form schema cannot exceed 30 sections.' };
    }

    const seenQuestionIds = new Set();
    const normalizedSections = [];

    for (let sIdx = 0; sIdx < schema.sections.length; sIdx += 1) {
        const sec = schema.sections[sIdx];
        if (!sec || typeof sec !== 'object') {
            return { error: `Section #${sIdx + 1} is invalid.` };
        }
        const secId = typeof sec.id === 'string' && sec.id.trim()
            ? sec.id.trim().slice(0, 64)
            : `section_${sIdx + 1}`;
        const secTitle = typeof sec.title === 'string' && sec.title.trim()
            ? sec.title.trim().slice(0, 200)
            : `Section ${sIdx + 1}`;
        const secDescription = typeof sec.description === 'string' ? sec.description.trim().slice(0, 1000) : '';
        const secBranch = typeof sec.branch === 'string' && sec.branch.trim() ? sec.branch.trim().slice(0, 80) : null;

        if (!Array.isArray(sec.questions)) {
            return { error: `Section "${secTitle}" must contain a questions array.` };
        }
        const normalizedQuestions = [];
        for (let qIdx = 0; qIdx < sec.questions.length; qIdx += 1) {
            const q = sec.questions[qIdx];
            if (!q || typeof q !== 'object') {
                return { error: `Question #${qIdx + 1} in "${secTitle}" is invalid.` };
            }
            const qId = typeof q.id === 'string' && q.id.trim()
                ? q.id.trim().slice(0, 80)
                : `${secId}_q${qIdx + 1}`;
            if (seenQuestionIds.has(qId)) {
                return { error: `Duplicate question ID "${qId}".` };
            }
            seenQuestionIds.add(qId);

            const qType = typeof q.type === 'string' && VALID_QUESTION_TYPES.has(q.type.trim())
                ? q.type.trim()
                : 'short_text';
            const qLabel = typeof q.label === 'string' && q.label.trim()
                ? q.label.trim().slice(0, 300)
                : '';
            if (!qLabel) {
                return { error: `Question "${qId}" must have a label.` };
            }

            const normalizedQ = {
                id: qId,
                type: qType,
                label: qLabel,
                required: Boolean(q.required)
            };
            if (typeof q.placeholder === 'string' && q.placeholder.trim()) {
                normalizedQ.placeholder = q.placeholder.trim().slice(0, 200);
            }
            if (q.allowOther) {
                normalizedQ.allowOther = true;
            }
            if (Number.isInteger(q.minSelected) && q.minSelected > 0) {
                normalizedQ.minSelected = q.minSelected;
            }
            if (qType === 'radio' || qType === 'checkbox' || qType === 'scale') {
                const rawOpts = Array.isArray(q.options) ? q.options : [];
                const normalizedOpts = rawOpts.map(normalizeOption).filter(Boolean);
                if (normalizedOpts.length === 0 && qType !== 'scale') {
                    return { error: `Question "${qLabel}" must define at least one option.` };
                }
                if (qType === 'scale' && normalizedOpts.length === 0) {
                    normalizedQ.options = ['1', '2', '3', '4', '5'];
                } else {
                    normalizedQ.options = rawOpts.map(opt => {
                        if (typeof opt === 'string') return opt.trim();
                        const norm = normalizeOption(opt);
                        if (!norm) return null;
                        return norm.nextSection || norm.value !== norm.label
                            ? { value: norm.value, label: norm.label, ...(norm.nextSection ? { nextSection: norm.nextSection } : {}) }
                            : norm.label;
                    }).filter(Boolean);
                }
            }
            normalizedQuestions.push(normalizedQ);
        }

        normalizedSections.push({
            id: secId,
            title: secTitle,
            description: secDescription,
            branch: secBranch,
            questions: normalizedQuestions
        });
    }

    const branchQuestionId = typeof schema.branchQuestionId === 'string' && schema.branchQuestionId.trim()
        ? schema.branchQuestionId.trim()
        : null;

    return {
        schema: {
            version: Number(schema.version) || 1,
            branchQuestionId,
            sections: normalizedSections
        }
    };
}

function getAllQuestions(schema) {
    const list = [];
    if (!schema || !Array.isArray(schema.sections)) return list;
    for (const section of schema.sections) {
        if (!section || !Array.isArray(section.questions)) continue;
        for (const q of section.questions) {
            list.push({
                ...q,
                sectionId: section.id,
                sectionTitle: section.title,
                branch: section.branch || null
            });
        }
    }
    return list;
}

function sanitizeAnswerText(value, maxLen = 4000) {
    if (value == null) return '';
    return String(value).trim().slice(0, maxLen);
}

function validateSubmissionAnswers(schema, rawAnswers, explicitBranchKey = null) {
    if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
        return { error: 'Answers payload must be an object.' };
    }

    const branchQuestionId = schema.branchQuestionId || null;
    let branchKey = null;
    if (branchQuestionId && typeof rawAnswers[branchQuestionId] === 'string' && rawAnswers[branchQuestionId].trim()) {
        branchKey = rawAnswers[branchQuestionId].trim();
    } else if (typeof explicitBranchKey === 'string' && explicitBranchKey.trim()) {
        branchKey = explicitBranchKey.trim();
    }

    const cleanedAnswers = {};
    const missingFields = [];

    for (const section of schema.sections || []) {
        if (section.branch && section.branch !== branchKey) {
            continue;
        }
        for (const q of section.questions || []) {
            const rawVal = rawAnswers[q.id];
            const otherKey = `${q.id}__other`;
            const otherText = q.allowOther ? sanitizeAnswerText(rawAnswers[otherKey], 500) : '';

            if (q.type === 'checkbox') {
                const selected = Array.isArray(rawVal)
                    ? [...new Set(rawVal.map(item => sanitizeAnswerText(item, 400)).filter(Boolean))]
                    : [];
                const effectiveCount = selected.length + (otherText && !selected.includes(otherText) ? 1 : 0);
                const minNeeded = q.minSelected || (q.required ? 1 : 0);
                if (q.required && effectiveCount < minNeeded) {
                    missingFields.push({
                        id: q.id,
                        label: q.label,
                        reason: minNeeded > 1 ? `Please select at least ${minNeeded} item(s).` : 'This field is required.'
                    });
                }
                cleanedAnswers[q.id] = selected;
                if (q.allowOther && otherText) {
                    cleanedAnswers[otherKey] = otherText;
                }
            } else if (q.type === 'radio' || q.type === 'scale') {
                const chosen = sanitizeAnswerText(rawVal, 400);
                if (q.required && !chosen && !otherText) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'Please select an option.' });
                }
                if (chosen) cleanedAnswers[q.id] = chosen;
                if (q.allowOther && otherText) cleanedAnswers[otherKey] = otherText;
            } else {
                const text = sanitizeAnswerText(rawVal, q.type === 'paragraph' ? 4000 : 500);
                if (q.required && !text) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'This field is required.' });
                }
                if (text) cleanedAnswers[q.id] = text;
            }
        }
    }

    if (missingFields.length > 0) {
        return {
            error: `Please complete all required fields (${missingFields[0].label}).`,
            missingFields
        };
    }

    return {
        branchKey,
        answers: cleanedAnswers
    };
}

function neutralizeCsvCell(value) {
    let str = value == null ? '' : String(value);
    // Neutralize formula injection (leading =, +, -, @, tab, CR — even after leading whitespace)
    if (/^[\s]*[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
    }
    // RFC-4180 CSV quoting
    if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

function formatAnswerForCsv(question, answers) {
    if (!answers || typeof answers !== 'object') return '';
    const val = answers[question.id];
    const otherVal = question.allowOther ? answers[`${question.id}__other`] : '';
    if (Array.isArray(val)) {
        const items = [...val];
        if (otherVal) items.push(`Other: ${otherVal}`);
        return items.join('; ');
    }
    if (val && otherVal) return `${val} (Other: ${otherVal})`;
    return val || otherVal || '';
}

function computeFormAnalytics(form, schema, allResponses, branchFilter = null) {
    const parsedResponses = allResponses.map(row => ({
        id: row.id,
        youth_id: row.youth_id,
        respondent_name: row.respondent_name || 'Guest',
        branch_key: row.branch_key || null,
        answers: safeParseJson(row.answers_json, {}) || {},
        submitted_at: row.submitted_at
    }));

    const totalResponses = parsedResponses.length;

    // Build branch label map from branch question options if present
    const branchLabels = new Map();
    const allQuestions = getAllQuestions(schema);
    if (schema.branchQuestionId) {
        const branchQ = allQuestions.find(q => q.id === schema.branchQuestionId);
        if (branchQ && Array.isArray(branchQ.options)) {
            for (const rawOpt of branchQ.options) {
                const norm = normalizeOption(rawOpt);
                if (norm) branchLabels.set(norm.value, norm.label);
            }
        }
    }

    const branchCounts = new Map();
    for (const [key] of branchLabels) {
        branchCounts.set(key, 0);
    }
    for (const resp of parsedResponses) {
        const key = resp.branch_key || 'general';
        branchCounts.set(key, (branchCounts.get(key) || 0) + 1);
    }

    const branchBreakdown = Array.from(branchCounts.entries()).map(([key, count]) => ({
        key,
        label: branchLabels.get(key) || (key === 'general' ? 'General' : key),
        count,
        percentage: totalResponses > 0 ? Math.round((count / totalResponses) * 1000) / 10 : 0
    }));

    const filtered = branchFilter
        ? parsedResponses.filter(r => r.branch_key === branchFilter)
        : parsedResponses;

    const questionAnalytics = allQuestions.map(q => {
        const eligibleResponses = q.branch
            ? filtered.filter(r => r.branch_key === q.branch)
            : filtered;

        if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'scale') {
            const optionDefs = (Array.isArray(q.options) ? q.options : []).map(normalizeOption).filter(Boolean);
            const countMap = new Map(optionDefs.map(o => [o.value, 0]));
            const labelMap = new Map(optionDefs.map(o => [o.value, o.label]));
            const otherResponses = [];
            let answeredCount = 0;

            for (const resp of eligibleResponses) {
                const val = resp.answers[q.id];
                const otherVal = q.allowOther ? resp.answers[`${q.id}__other`] : '';
                let hadAnswer = false;
                if (q.type === 'checkbox') {
                    const arr = Array.isArray(val) ? val : [];
                    if (arr.length > 0) hadAnswer = true;
                    for (const item of arr) {
                        if (!countMap.has(item)) {
                            countMap.set(item, 0);
                            labelMap.set(item, item);
                        }
                        countMap.set(item, countMap.get(item) + 1);
                    }
                } else if (typeof val === 'string' && val.trim()) {
                    hadAnswer = true;
                    if (!countMap.has(val)) {
                        countMap.set(val, 0);
                        labelMap.set(val, val);
                    }
                    countMap.set(val, countMap.get(val) + 1);
                }
                if (otherVal) {
                    hadAnswer = true;
                    otherResponses.push({
                        responseId: resp.id,
                        respondentName: resp.respondent_name,
                        text: otherVal
                    });
                }
                if (hadAnswer) answeredCount += 1;
            }

            const denom = eligibleResponses.length;
            const options = Array.from(countMap.entries()).map(([value, count]) => ({
                value,
                label: labelMap.get(value) || value,
                count,
                percentage: denom > 0 ? Math.round((count / denom) * 1000) / 10 : 0
            }));

            return {
                id: q.id,
                sectionId: q.sectionId,
                sectionTitle: q.sectionTitle,
                branch: q.branch,
                type: q.type,
                label: q.label,
                eligibleCount: denom,
                answeredCount,
                options,
                otherResponses
            };
        }

        const textResponses = [];
        for (const resp of eligibleResponses) {
            const val = resp.answers[q.id];
            if (typeof val === 'string' && val.trim()) {
                textResponses.push({
                    responseId: resp.id,
                    respondentName: resp.respondent_name,
                    branchKey: resp.branch_key,
                    submittedAt: resp.submitted_at,
                    text: val
                });
            }
        }
        return {
            id: q.id,
            sectionId: q.sectionId,
            sectionTitle: q.sectionTitle,
            branch: q.branch,
            type: q.type,
            label: q.label,
            eligibleCount: eligibleResponses.length,
            answeredCount: textResponses.length,
            textResponses
        };
    });

    return {
        form: {
            id: form.id,
            slug: form.slug,
            title: form.title,
            description: form.description,
            status: form.status,
            allow_public: Number(form.allow_public) === 1
        },
        totalResponses,
        filteredResponsesCount: filtered.length,
        branchFilter: branchFilter || null,
        branchBreakdown,
        questions: questionAnalytics,
        responses: filtered
    };
}

function mountFogFormsRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        loadOptionalAuthorizationContext,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        logActivity
    } = deps;

    const submitRateBuckets = new Map();
    const rateCleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [ip, timestamps] of submitRateBuckets) {
            const fresh = timestamps.filter(ts => now - ts < FORM_SUBMIT_RATE_WINDOW_MS);
            if (fresh.length === 0) submitRateBuckets.delete(ip);
            else submitRateBuckets.set(ip, fresh);
        }
    }, 5 * 60 * 1000);
    rateCleanupTimer.unref();

    function checkSubmitRateLimit(req) {
        const ip = (req.ip || (req.socket && req.socket.remoteAddress) || 'unknown').toString();
        const now = Date.now();
        const existing = submitRateBuckets.get(ip) || [];
        const fresh = existing.filter(ts => now - ts < FORM_SUBMIT_RATE_WINDOW_MS);
        if (fresh.length >= FORM_SUBMIT_RATE_LIMIT) {
            submitRateBuckets.set(ip, fresh);
            return false;
        }
        if (!submitRateBuckets.has(ip) && submitRateBuckets.size >= FORM_SUBMIT_MAX_IP_KEYS) {
            const oldestKey = submitRateBuckets.keys().next().value;
            if (oldestKey) submitRateBuckets.delete(oldestKey);
        }
        fresh.push(now);
        submitRateBuckets.set(ip, fresh);
        return true;
    }

    function hasFormsLeaderPermission(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'access_directory') ||
            authorizationHasPermission(auth, 'access_permissions') ||
            authorizationHasPermission(auth, 'manage_permissions') ||
            authorizationHasPermission(auth, 'access_events')
        );
    }

    // 1. Clean short shareable link: GET /form/:slug
    app.get('/form/:slug', (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        const rawSlug = typeof req.params.slug === 'string' ? req.params.slug.trim() : '';
        if (!isValidSlugParam(rawSlug)) {
            return res.status(404).type('text/plain').send('Form not found.');
        }
        return res.redirect(302, `/?form=${encodeURIComponent(rawSlug.toLowerCase())}`);
    });

    // 2. Public/Member form definition fetch: GET /api/forms/public/:slug
    app.get('/api/forms/public/:slug', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rawSlug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
            if (!isValidSlugParam(rawSlug)) {
                return res.status(400).json({ success: false, error: 'Invalid form slug.' });
            }
            const form = await dbGet(db, `SELECT * FROM fog_forms WHERE slug = ?`, [rawSlug]);
            if (!form) {
                return res.status(404).json({ success: false, error: 'Form not found.' });
            }

            const auth = await loadOptionalAuthorizationContext(req);
            const isLeader = Boolean(auth && hasFormsLeaderPermission(auth));

            if (form.status !== 'active' && !isLeader) {
                return res.status(403).json({
                    success: false,
                    error: form.status === 'closed'
                        ? 'This form is now closed and no longer accepting responses.'
                        : 'This form is not published yet.',
                    status: form.status
                });
            }

            if (Number(form.allow_public) !== 1 && !auth) {
                return res.status(401).json({
                    success: false,
                    error: 'Please sign in to access this form.'
                });
            }

            const schema = safeParseJson(form.schema_json, { version: 1, sections: [] });
            return res.json({
                success: true,
                form: {
                    id: form.id,
                    slug: form.slug,
                    title: form.title,
                    description: form.description || '',
                    confirmation_message: form.confirmation_message || 'Thank you! Your response has been recorded.',
                    status: form.status,
                    allow_public: Number(form.allow_public) === 1,
                    schema
                }
            });
        } catch (error) {
            console.error('[FOG Forms] GET /api/forms/public/:slug error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load form.' });
        }
    });

    // 3. Submit response: POST /api/forms/:slug/submit
    app.post('/api/forms/:slug/submit', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            if (!checkSubmitRateLimit(req)) {
                return res.status(429).json({
                    success: false,
                    error: 'Too many form submissions from this device. Please wait a few minutes and try again.'
                });
            }

            const rawSlug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
            if (!isValidSlugParam(rawSlug)) {
                return res.status(400).json({ success: false, error: 'Invalid form slug.' });
            }
            const form = await dbGet(db, `SELECT * FROM fog_forms WHERE slug = ?`, [rawSlug]);
            if (!form) {
                return res.status(404).json({ success: false, error: 'Form not found.' });
            }
            if (form.status !== 'active') {
                return res.status(403).json({
                    success: false,
                    error: 'This form is not currently accepting responses.'
                });
            }

            const auth = await loadOptionalAuthorizationContext(req);
            if (Number(form.allow_public) !== 1 && !auth) {
                return res.status(401).json({
                    success: false,
                    error: 'Please sign in before submitting this form.'
                });
            }

            const schema = safeParseJson(form.schema_json, null);
            if (!schema) {
                return res.status(500).json({ success: false, error: 'Form schema is invalid.' });
            }

            const rawAnswers = req.body && req.body.answers && typeof req.body.answers === 'object'
                ? req.body.answers
                : req.body;
            const validation = validateSubmissionAnswers(
                schema,
                rawAnswers,
                req.body && typeof req.body.branch_key === 'string' ? req.body.branch_key : null
            );
            if (validation.error) {
                return res.status(400).json({
                    success: false,
                    error: validation.error,
                    missingFields: validation.missingFields || []
                });
            }

            const youthId = auth && Number.isSafeInteger(auth.youthId) && auth.youthId > 0 ? auth.youthId : null;
            const respondentName = sanitizeAnswerText(
                (req.body && req.body.respondent_name) ||
                validation.answers.full_name ||
                (auth && auth.member && auth.member.name) ||
                (auth && auth.username) ||
                'Guest Respondent',
                200
            );
            const nowIso = new Date().toISOString();

            const inserted = await dbRun(
                db,
                `INSERT INTO fog_form_responses (
                    form_id, youth_id, respondent_name, branch_key, answers_json, submitted_at
                ) VALUES (?, ?, ?, ?, ?, ?)`,
                [
                    form.id,
                    youthId,
                    respondentName,
                    validation.branchKey,
                    JSON.stringify(validation.answers),
                    nowIso
                ]
            );

            logActivity(
                auth ? getCanonicalAuditActor(auth) : respondentName,
                'FOG_FORM_SUBMITTED',
                `Submitted form "${form.slug}" (response #${inserted.lastID})`
            );

            return res.status(201).json({
                success: true,
                responseId: inserted.lastID,
                branch_key: validation.branchKey,
                confirmation_message: form.confirmation_message || 'Thank you! Your response has been recorded.'
            });
        } catch (error) {
            console.error('[FOG Forms] POST /api/forms/:slug/submit error:', error);
            return res.status(500).json({ success: false, error: 'Unable to submit form response.' });
        }
    });

    // 4. Leader: List all forms with response counts: GET /api/forms
    app.get(
        '/api/forms',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const rows = await dbAll(
                    db,
                    `SELECT f.*,
                            COUNT(r.id) AS response_count,
                            MAX(r.submitted_at) AS last_response_at
                     FROM fog_forms f
                     LEFT JOIN fog_form_responses r ON r.form_id = f.id
                     GROUP BY f.id
                     ORDER BY f.id DESC`
                );
                const forms = rows.map(row => ({
                    id: row.id,
                    slug: row.slug,
                    title: row.title,
                    description: row.description || '',
                    confirmation_message: row.confirmation_message || '',
                    status: row.status,
                    allow_public: Number(row.allow_public) === 1,
                    schema: safeParseJson(row.schema_json, { version: 1, sections: [] }),
                    response_count: Number(row.response_count || 0),
                    last_response_at: row.last_response_at || null,
                    created_by: row.created_by,
                    created_at: row.created_at,
                    updated_at: row.updated_at
                }));
                return res.json({ success: true, forms });
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms error:', error);
                return res.status(500).json({ success: false, error: 'Unable to list forms.' });
            }
        }
    );

    // 5. Leader: Create form: POST /api/forms
    app.post(
        '/api/forms',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const body = req.body || {};
                const title = sanitizeAnswerText(body.title, 200);
                if (!title) {
                    return res.status(400).json({ success: false, error: 'Form title is required.' });
                }
                const slug = normalizeSlug(body.slug || title);
                if (!slug) {
                    return res.status(400).json({ success: false, error: 'Provide a valid URL slug (letters, numbers, hyphens).' });
                }
                const status = typeof body.status === 'string' && VALID_FORM_STATUSES.has(body.status.trim())
                    ? body.status.trim()
                    : 'active';
                const allowPublic = body.allow_public === false || body.allow_public === 0 ? 0 : 1;
                const description = sanitizeAnswerText(body.description, 2000);
                const confirmationMessage = sanitizeAnswerText(
                    body.confirmation_message || 'Thank you! Your response has been recorded.',
                    2000
                );

                const schemaCheck = validateAndNormalizeSchema(body.schema || body.schema_json);
                if (schemaCheck.error) {
                    return res.status(400).json({ success: false, error: schemaCheck.error });
                }

                const existing = await dbGet(db, `SELECT id FROM fog_forms WHERE slug = ?`, [slug]);
                if (existing) {
                    return res.status(409).json({ success: false, error: `A form with slug "${slug}" already exists.` });
                }

                const actor = getCanonicalAuditActor(req.auth);
                const nowIso = new Date().toISOString();
                const inserted = await dbRun(
                    db,
                    `INSERT INTO fog_forms (
                        slug, title, description, confirmation_message, status, allow_public,
                        schema_json, created_by, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        slug,
                        title,
                        description,
                        confirmationMessage,
                        status,
                        allowPublic,
                        JSON.stringify(schemaCheck.schema),
                        actor,
                        nowIso,
                        nowIso
                    ]
                );

                logActivity(actor, 'FOG_FORM_CREATED', `Created FOG Form "${title}" (${slug})`);

                return res.status(201).json({
                    success: true,
                    form: {
                        id: inserted.lastID,
                        slug,
                        title,
                        description,
                        confirmation_message: confirmationMessage,
                        status,
                        allow_public: allowPublic === 1,
                        schema: schemaCheck.schema,
                        response_count: 0,
                        created_by: actor,
                        created_at: nowIso,
                        updated_at: nowIso
                    }
                });
            } catch (error) {
                console.error('[FOG Forms] POST /api/forms error:', error);
                return res.status(500).json({ success: false, error: 'Unable to create form.' });
            }
        }
    );

    // 6. Leader: Update form: PUT /api/forms/:id
    app.put(
        '/api/forms/:id',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const formId = parsePositiveInt(req.params.id);
                if (!formId) return res.status(400).json({ success: false, error: 'Invalid form ID.' });
                const existing = await dbGet(db, `SELECT * FROM fog_forms WHERE id = ?`, [formId]);
                if (!existing) return res.status(404).json({ success: false, error: 'Form not found.' });

                const body = req.body || {};
                const title = body.title !== undefined ? sanitizeAnswerText(body.title, 200) : existing.title;
                if (!title) return res.status(400).json({ success: false, error: 'Form title is required.' });

                const slug = body.slug !== undefined ? normalizeSlug(body.slug) : existing.slug;
                if (!slug) return res.status(400).json({ success: false, error: 'Invalid form slug.' });

                if (slug !== existing.slug) {
                    const collision = await dbGet(db, `SELECT id FROM fog_forms WHERE slug = ? AND id != ?`, [slug, formId]);
                    if (collision) {
                        return res.status(409).json({ success: false, error: `Slug "${slug}" is already used by another form.` });
                    }
                }

                const status = body.status !== undefined
                    ? (typeof body.status === 'string' && VALID_FORM_STATUSES.has(body.status.trim()) ? body.status.trim() : null)
                    : existing.status;
                if (!status) return res.status(400).json({ success: false, error: 'Invalid status. Use active, draft, or closed.' });

                const allowPublic = body.allow_public !== undefined
                    ? (body.allow_public === false || body.allow_public === 0 ? 0 : 1)
                    : Number(existing.allow_public);
                const description = body.description !== undefined
                    ? sanitizeAnswerText(body.description, 2000)
                    : (existing.description || '');
                const confirmationMessage = body.confirmation_message !== undefined
                    ? sanitizeAnswerText(body.confirmation_message, 2000)
                    : (existing.confirmation_message || '');

                let normalizedSchema = safeParseJson(existing.schema_json, { version: 1, sections: [] });
                if (body.schema !== undefined || body.schema_json !== undefined) {
                    const schemaCheck = validateAndNormalizeSchema(body.schema !== undefined ? body.schema : body.schema_json);
                    if (schemaCheck.error) {
                        return res.status(400).json({ success: false, error: schemaCheck.error });
                    }
                    normalizedSchema = schemaCheck.schema;
                }

                const nowIso = new Date().toISOString();
                await dbRun(
                    db,
                    `UPDATE fog_forms
                     SET slug = ?, title = ?, description = ?, confirmation_message = ?,
                         status = ?, allow_public = ?, schema_json = ?, updated_at = ?
                     WHERE id = ?`,
                    [
                        slug,
                        title,
                        description,
                        confirmationMessage,
                        status,
                        allowPublic,
                        JSON.stringify(normalizedSchema),
                        nowIso,
                        formId
                    ]
                );

                logActivity(getCanonicalAuditActor(req.auth), 'FOG_FORM_UPDATED', `Updated FOG Form #${formId} (${slug})`);

                return res.json({
                    success: true,
                    form: {
                        id: formId,
                        slug,
                        title,
                        description,
                        confirmation_message: confirmationMessage,
                        status,
                        allow_public: allowPublic === 1,
                        schema: normalizedSchema,
                        updated_at: nowIso
                    }
                });
            } catch (error) {
                console.error('[FOG Forms] PUT /api/forms/:id error:', error);
                return res.status(500).json({ success: false, error: 'Unable to update form.' });
            }
        }
    );

    // 7. Leader: Analytics: GET /api/forms/:id/analytics
    app.get(
        '/api/forms/:id/analytics',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const formId = parsePositiveInt(req.params.id);
                if (!formId) return res.status(400).json({ success: false, error: 'Invalid form ID.' });
                const form = await dbGet(db, `SELECT * FROM fog_forms WHERE id = ?`, [formId]);
                if (!form) return res.status(404).json({ success: false, error: 'Form not found.' });

                const schema = safeParseJson(form.schema_json, { version: 1, sections: [] });
                const rows = await dbAll(
                    db,
                    `SELECT id, youth_id, respondent_name, branch_key, answers_json, submitted_at
                     FROM fog_form_responses
                     WHERE form_id = ?
                     ORDER BY id DESC`,
                    [formId]
                );

                const branchFilter = req.query && typeof req.query.branch === 'string' && req.query.branch.trim()
                    ? req.query.branch.trim()
                    : null;
                const analytics = computeFormAnalytics(form, schema, rows, branchFilter);
                return res.json({ success: true, ...analytics });
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms/:id/analytics error:', error);
                return res.status(500).json({ success: false, error: 'Unable to compute form analytics.' });
            }
        }
    );

    // 8. Leader: CSV Export with UTF-8 BOM + Formula Injection Neutralization: GET /api/forms/:id/export.csv
    app.get(
        '/api/forms/:id/export.csv',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const formId = parsePositiveInt(req.params.id);
                if (!formId) return res.status(400).json({ success: false, error: 'Invalid form ID.' });
                const form = await dbGet(db, `SELECT * FROM fog_forms WHERE id = ?`, [formId]);
                if (!form) return res.status(404).json({ success: false, error: 'Form not found.' });

                const schema = safeParseJson(form.schema_json, { version: 1, sections: [] });
                const questions = getAllQuestions(schema);
                const rows = await dbAll(
                    db,
                    `SELECT id, youth_id, respondent_name, branch_key, answers_json, submitted_at
                     FROM fog_form_responses
                     WHERE form_id = ?
                     ORDER BY id ASC`,
                    [formId]
                );

                const headerCells = [
                    'Response ID',
                    'Submitted At',
                    'Respondent Name',
                    'Youth ID',
                    'Branch',
                    ...questions.map(q => q.label)
                ];

                const lines = [headerCells.map(neutralizeCsvCell).join(',')];
                for (const row of rows) {
                    const answers = safeParseJson(row.answers_json, {}) || {};
                    const cells = [
                        row.id,
                        row.submitted_at || '',
                        row.respondent_name || '',
                        row.youth_id == null ? '' : row.youth_id,
                        row.branch_key || '',
                        ...questions.map(q => formatAnswerForCsv(q, answers))
                    ];
                    lines.push(cells.map(neutralizeCsvCell).join(','));
                }

                const safeFileSlug = (form.slug || `form-${form.id}`).replace(/[^a-z0-9_-]+/gi, '-');
                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', `attachment; filename="${safeFileSlug}-responses.csv"`);
                return res.send(`\uFEFF${lines.join('\r\n')}`);
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms/:id/export.csv error:', error);
                return res.status(500).json({ success: false, error: 'Unable to export CSV.' });
            }
        }
    );
}

module.exports = {
    neutralizeCsvCell,
    validateSubmissionAnswers,
    validateAndNormalizeSchema,
    computeFormAnalytics,
    mountFogFormsRoutes
};
