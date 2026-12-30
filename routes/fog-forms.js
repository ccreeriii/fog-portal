'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {
    loadMemberFormParticipations,
    hasEmberCareScopeForYouth
} = require('../lib/form-participations');

const fsp = fs.promises;

const VALID_FORM_STATUSES = new Set(['active', 'draft', 'closed']);
const VALID_QUESTION_TYPES = new Set([
    'short_text',
    'paragraph',
    'radio',
    'checkbox',
    'dropdown',
    'scale',
    'rating',
    'date',
    'time',
    'email',
    'phone',
    'image_block'
]);
const SAFE_THEME_COLORS = new Set([
    '#EA580C',
    '#4F46E5',
    '#059669',
    '#DC2626',
    '#0284C7',
    '#7C3AED'
]);
const VALID_CONDITION_OPERATORS = new Set([
    'equals',
    'not_equals',
    'contains',
    'is_answered'
]);
const VALID_AFTER_SECTION_ACTIONS = new Set(['next', 'goto', 'submit']);
const ALLOWED_IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);
const ALLOWED_IMAGE_MIMES = new Map([
    ['image/png', 'png'],
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/webp', 'webp'],
    ['image/gif', 'gif']
]);
const FORM_IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const FORM_SUBMIT_RATE_WINDOW_MS = 15 * 60 * 1000;
const FORM_SUBMIT_RATE_LIMIT = 25;
const FORM_SUBMIT_MAX_IP_KEYS = 2048;
const FORM_LOOKUP_RATE_WINDOW_MS = 60 * 1000;
const FORM_LOOKUP_RATE_LIMIT = 60;
const FORM_LOOKUP_MAX_IP_KEYS = 2048;
const FORM_LOOKUP_MAX_RESULTS = 12;
const FULL_NAME_LABEL_RE = /^(full\s*name|your\s*full\s*name|your\s*name|name)$/i;

const WELL_KNOWN_BRANCH_LABELS = Object.freeze({
    new_facilitator: 'Brand-New / First-Time Facilitator',
    returning_facilitator: 'Returning / Experienced Facilitator',
    general: 'General'
});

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

function sanitizeMediaUrl(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim().slice(0, 500);
    if (!trimmed) return '';
    if (/[\r\n\t\0]/.test(trimmed)) return '';
    // Allow safe local uploaded paths under /uploads/, /img/, /runtime-media/
    if (trimmed.startsWith('/')) {
        if (trimmed.startsWith('//') || trimmed.includes('..') || trimmed.includes('\\')) return '';
        if (/^\/(?:uploads|img|runtime-media)\/[A-Za-z0-9._\-/]+$/.test(trimmed)) {
            return trimmed;
        }
        return '';
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
    } catch {
        return '';
    }
    return '';
}

function normalizeThemeColor(raw) {
    if (typeof raw !== 'string') return '#EA580C';
    const upper = raw.trim().toUpperCase();
    return SAFE_THEME_COLORS.has(upper) ? upper : '#EA580C';
}

function normalizeScheduleDate(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().slice(0, 40);
    if (!trimmed) return null;
    const ts = Date.parse(trimmed);
    if (!Number.isFinite(ts)) return null;
    return trimmed;
}

function normalizeOption(opt) {
    if (typeof opt === 'string') {
        const trimmed = opt.trim();
        return trimmed ? { value: trimmed, label: trimmed, nextSection: null, goToSectionId: '' } : null;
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
        const goToSectionId = typeof opt.goToSectionId === 'string' && opt.goToSectionId.trim()
            ? opt.goToSectionId.trim()
            : '';
        return { value, label, nextSection, goToSectionId };
    }
    return null;
}

function normalizeCondition(rawCondition) {
    if (!rawCondition || typeof rawCondition !== 'object' || !rawCondition.enabled) {
        return null;
    }
    const sourceQuestionId = typeof rawCondition.sourceQuestionId === 'string'
        ? rawCondition.sourceQuestionId.trim().slice(0, 80)
        : '';
    if (!sourceQuestionId) return null;
    const operator = typeof rawCondition.operator === 'string' && VALID_CONDITION_OPERATORS.has(rawCondition.operator.trim())
        ? rawCondition.operator.trim()
        : 'equals';
    const value = rawCondition.value == null ? '' : String(rawCondition.value).trim().slice(0, 400);
    return {
        enabled: true,
        sourceQuestionId,
        operator,
        value
    };
}

const VALID_OPTION_SOURCES = new Set(['custom', 'active_sites']);

function isChoiceQuestionType(qType) {
    return qType === 'radio' || qType === 'checkbox' || qType === 'dropdown';
}

function questionHasExplicitOtherOption(q) {
    if (!q || !Array.isArray(q.options)) return false;
    return q.options.some(rawOpt => {
        const norm = normalizeOption(rawOpt);
        return Boolean(norm && (norm.value.toLowerCase() === 'other' || norm.label.toLowerCase() === 'other'));
    });
}

async function hasTable(database, tableName) {
    const row = await dbGet(
        database,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    return Boolean(row);
}

async function loadActiveSitesForForms(database) {
    if (!(await hasTable(database, 'sites'))) {
        return { siteNames: [], siteRows: [] };
    }
    const rows = await dbAll(
        database,
        `SELECT name, area
         FROM sites
         WHERE is_active = 1
         ORDER BY is_default_hub DESC, sort_order ASC, name ASC`
    );
    const seen = new Set();
    const siteNames = [];
    const siteRows = [];
    for (const row of rows) {
        const name = typeof row.name === 'string' ? row.name.trim() : '';
        if (!name) continue;
        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        siteNames.push(name);
        siteRows.push({
            name,
            area: typeof row.area === 'string' ? row.area.trim() : ''
        });
    }
    return { siteNames, siteRows };
}

function schemaUsesActiveSites(schema) {
    if (!schema || !Array.isArray(schema.sections)) return false;
    for (const sec of schema.sections) {
        if (!sec || !Array.isArray(sec.questions)) continue;
        for (const q of sec.questions) {
            if (q && isChoiceQuestionType(q.type) && q.optionSource === 'active_sites') {
                return true;
            }
        }
    }
    return false;
}

async function hydrateSchemaActiveSites(database, schema) {
    if (!schema || typeof schema !== 'object' || !Array.isArray(schema.sections)) {
        return schema;
    }
    if (!schemaUsesActiveSites(schema)) {
        return schema;
    }
    const { siteNames, siteRows } = await loadActiveSitesForForms(database);
    const hydratedSections = schema.sections.map(sec => {
        if (!sec || typeof sec !== 'object') return sec;
        const hydratedQuestions = (Array.isArray(sec.questions) ? sec.questions : []).map(q => {
            if (!q || !isChoiceQuestionType(q.type) || q.optionSource !== 'active_sites') {
                return q;
            }
            const includeOther = Boolean(q.allowOther || questionHasExplicitOtherOption(q));
            const options = [...siteNames];
            if (includeOther && !options.some(opt => opt.toLowerCase() === 'other')) {
                options.push('Other');
            }
            return {
                ...q,
                optionSource: 'active_sites',
                options,
                activeSitesMeta: siteRows
            };
        });
        return {
            ...sec,
            questions: hydratedQuestions
        };
    });
    return {
        ...schema,
        sections: hydratedSections
    };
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
        const afterSectionAction = typeof sec.afterSectionAction === 'string' && VALID_AFTER_SECTION_ACTIONS.has(sec.afterSectionAction.trim())
            ? sec.afterSectionAction.trim()
            : 'next';
        const afterSectionTarget = afterSectionAction === 'goto' && typeof sec.afterSectionTarget === 'string' && sec.afterSectionTarget.trim()
            ? sec.afterSectionTarget.trim().slice(0, 64)
            : '';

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

            const rawQType = typeof q.type === 'string' ? q.type.trim().toLowerCase() : '';
            const mappedQType = rawQType === 'select' ? 'dropdown' : rawQType;
            const qType = VALID_QUESTION_TYPES.has(mappedQType)
                ? mappedQType
                : 'short_text';
            const rawLabel = typeof q.label === 'string' && q.label.trim()
                ? q.label.trim().slice(0, 300)
                : (qType === 'image_block' && typeof q.title === 'string' && q.title.trim()
                    ? q.title.trim().slice(0, 300)
                    : (qType === 'image_block' ? 'Image' : ''));
            if (!rawLabel) {
                return { error: `Question "${qId}" must have a label.` };
            }

            const normalizedQ = {
                id: qId,
                type: qType,
                label: rawLabel,
                required: qType === 'image_block' ? false : Boolean(q.required)
            };
            if (typeof q.placeholder === 'string' && q.placeholder.trim()) {
                normalizedQ.placeholder = q.placeholder.trim().slice(0, 200);
            }
            if (typeof q.helpText === 'string' && q.helpText.trim()) {
                normalizedQ.helpText = q.helpText.trim().slice(0, 500);
            }
            const cleanImageUrl = sanitizeMediaUrl(q.imageUrl);
            if (cleanImageUrl) {
                normalizedQ.imageUrl = cleanImageUrl;
            }
            if (qType === 'image_block') {
                if (typeof q.caption === 'string' && q.caption.trim()) {
                    normalizedQ.caption = q.caption.trim().slice(0, 500);
                }
            }
            if (q.allowOther && (qType === 'radio' || qType === 'checkbox' || qType === 'dropdown')) {
                normalizedQ.allowOther = true;
            }
            if (q.routeByAnswer && (qType === 'radio' || qType === 'dropdown')) {
                normalizedQ.routeByAnswer = true;
            }
            if (qType === 'checkbox' && Number.isInteger(q.minSelected) && q.minSelected > 0) {
                normalizedQ.minSelected = q.minSelected;
            }

            if (qType === 'radio' || qType === 'checkbox' || qType === 'dropdown') {
                const rawOptionSource = typeof q.optionSource === 'string' ? q.optionSource.trim().toLowerCase() : '';
                const optionSource = VALID_OPTION_SOURCES.has(rawOptionSource) ? rawOptionSource : 'custom';
                const rawOpts = Array.isArray(q.options) ? q.options : [];
                const normalizedOpts = rawOpts.map(normalizeOption).filter(Boolean);
                if (optionSource === 'active_sites') {
                    normalizedQ.optionSource = 'active_sites';
                    const hasExplicitOther = normalizedOpts.some(
                        opt => opt.value.toLowerCase() === 'other' || opt.label.toLowerCase() === 'other'
                    );
                    normalizedQ.options = hasExplicitOther ? ['Other'] : [];
                } else {
                    if (normalizedOpts.length === 0) {
                        return { error: `Question "${rawLabel}" must define at least one option.` };
                    }
                    normalizedQ.options = normalizedOpts.map(norm => {
                        const needsObj = Boolean(norm.nextSection || norm.goToSectionId || norm.value !== norm.label);
                        if (!needsObj) return norm.label;
                        const obj = { value: norm.value, label: norm.label };
                        if (norm.nextSection) obj.nextSection = norm.nextSection;
                        if (norm.goToSectionId) obj.goToSectionId = norm.goToSectionId;
                        return obj;
                    });
                }
            } else if (qType === 'scale') {
                let scaleMin = Number.isInteger(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
                let scaleMax = Number.isInteger(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
                scaleMin = Math.max(0, Math.min(9, scaleMin));
                scaleMax = Math.max(scaleMin + 1, Math.min(10, scaleMax));
                normalizedQ.scaleMin = scaleMin;
                normalizedQ.scaleMax = scaleMax;
                if (typeof q.minLabel === 'string' && q.minLabel.trim()) {
                    normalizedQ.minLabel = q.minLabel.trim().slice(0, 80);
                }
                if (typeof q.maxLabel === 'string' && q.maxLabel.trim()) {
                    normalizedQ.maxLabel = q.maxLabel.trim().slice(0, 80);
                }
                const generated = [];
                for (let n = scaleMin; n <= scaleMax; n += 1) generated.push(String(n));
                normalizedQ.options = generated;
            } else if (qType === 'rating') {
                normalizedQ.ratingMax = 5;
                normalizedQ.options = ['1', '2', '3', '4', '5'];
            }

            const cond = normalizeCondition(q.condition);
            if (cond) {
                normalizedQ.condition = cond;
            }

            normalizedQuestions.push(normalizedQ);
        }

        const builtSection = {
            id: secId,
            title: secTitle,
            description: secDescription,
            branch: secBranch,
            questions: normalizedQuestions
        };
        if (afterSectionAction !== 'next') {
            builtSection.afterSectionAction = afterSectionAction;
            if (afterSectionAction === 'goto' && afterSectionTarget) {
                builtSection.afterSectionTarget = afterSectionTarget;
            }
        }
        normalizedSections.push(builtSection);
    }

    const branchQuestionId = typeof schema.branchQuestionId === 'string' && schema.branchQuestionId.trim()
        ? schema.branchQuestionId.trim().slice(0, 80)
        : null;
    const bannerImageUrl = sanitizeMediaUrl(schema.bannerImageUrl);
    const themeColor = normalizeThemeColor(schema.themeColor);
    const submitLabel = typeof schema.submitLabel === 'string' && schema.submitLabel.trim()
        ? schema.submitLabel.trim().slice(0, 80)
        : 'Submit Response';
    const oneResponsePerUser = Boolean(schema.oneResponsePerUser);
    const openAt = normalizeScheduleDate(schema.openAt);
    const closeAt = normalizeScheduleDate(schema.closeAt);

    const normalizedSchema = {
        version: Math.max(2, Number(schema.version) || 2),
        branchQuestionId,
        themeColor,
        submitLabel,
        oneResponsePerUser,
        sections: normalizedSections
    };
    if (bannerImageUrl) normalizedSchema.bannerImageUrl = bannerImageUrl;
    if (openAt) normalizedSchema.openAt = openAt;
    if (closeAt) normalizedSchema.closeAt = closeAt;

    return { schema: normalizedSchema };
}

function getAllQuestions(schema, { includeDisplayBlocks = false } = {}) {
    const list = [];
    if (!schema || !Array.isArray(schema.sections)) return list;
    for (const section of schema.sections) {
        if (!section || !Array.isArray(section.questions)) continue;
        for (const q of section.questions) {
            if (!includeDisplayBlocks && q.type === 'image_block') continue;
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

function normalizeComparableName(value) {
    return String(value == null ? '' : value)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

function escapeSqlLikePattern(value) {
    return String(value == null ? '' : value).replace(/[\\%_]/g, '\\$&');
}

function findFullNameQuestion(schema) {
    const questions = getAllQuestions(schema, { includeDisplayBlocks: false });
    const byId = questions.find(q => q.id === 'full_name' || q.id === 'respondent_name');
    if (byId) return byId;
    return (
        questions.find(
            q => q.type === 'short_text' && FULL_NAME_LABEL_RE.test(String(q.label || '').trim())
        ) || null
    );
}

function evaluateQuestionCondition(question, answers) {
    if (!question || !question.condition || !question.condition.enabled) return true;
    const { sourceQuestionId, operator = 'equals', value = '' } = question.condition;
    if (!sourceQuestionId) return true;

    const srcVal = answers ? answers[sourceQuestionId] : undefined;
    const target = String(value == null ? '' : value).trim().toLowerCase();

    if (operator === 'is_answered') {
        if (Array.isArray(srcVal)) return srcVal.length > 0;
        return String(srcVal == null ? '' : srcVal).trim().length > 0;
    }

    if (Array.isArray(srcVal)) {
        const normalized = srcVal.map(item => String(item == null ? '' : item).trim().toLowerCase());
        if (operator === 'equals') return normalized.includes(target);
        if (operator === 'not_equals') return !normalized.includes(target);
        if (operator === 'contains') return normalized.some(item => item.includes(target));
        return true;
    }

    const actual = String(srcVal == null ? '' : srcVal).trim().toLowerCase();
    if (operator === 'equals') return actual === target;
    if (operator === 'not_equals') return actual !== target;
    if (operator === 'contains') return target ? actual.includes(target) : actual.length > 0;
    return true;
}

function resolveOptionRouteTarget(question, rawAnswers) {
    if (!question || (question.type !== 'radio' && question.type !== 'dropdown')) return null;
    const chosen = sanitizeAnswerText(rawAnswers && rawAnswers[question.id], 400);
    if (!chosen) return null;
    const opts = (Array.isArray(question.options) ? question.options : []).map(normalizeOption).filter(Boolean);
    const matched = opts.find(o => o.value === chosen || o.label === chosen);
    if (!matched) return null;
    const target = matched.goToSectionId || matched.nextSection || '';
    if (!target) return null;
    return { target, branchValue: matched.value };
}

function computeVisitedSections(schema, rawAnswers, branchKey = null) {
    const sections = Array.isArray(schema && schema.sections) ? schema.sections : [];
    if (sections.length === 0) return { sections: [], derivedBranchKey: branchKey };

    const byId = new Map();
    sections.forEach((s, idx) => byId.set(s.id, idx));

    const findNextEligibleIndex = (fromIndex, activeBranch) => {
        for (let idx = fromIndex + 1; idx < sections.length; idx += 1) {
            const candidate = sections[idx];
            if (!candidate.branch || candidate.branch === activeBranch) {
                return idx;
            }
        }
        return -1;
    };

    // Start at first eligible section
    let currentIndex = sections.findIndex(s => !s.branch || s.branch === branchKey);
    if (currentIndex === -1) currentIndex = 0;

    const visitedIds = new Set();
    const pathSections = [];
    let derivedBranchKey = branchKey;

    while (currentIndex >= 0 && currentIndex < sections.length) {
        const sec = sections[currentIndex];
        if (!sec || visitedIds.has(sec.id)) break;
        visitedIds.add(sec.id);
        pathSections.push(sec);

        // Check Google Forms / legacy option-level routing on visible questions
        let routeTarget = '';
        for (const q of sec.questions || []) {
            if (!evaluateQuestionCondition(q, rawAnswers)) continue;
            const routed = resolveOptionRouteTarget(q, rawAnswers);
            if (routed && routed.target) {
                routeTarget = routed.target;
                if (!derivedBranchKey && routed.branchValue) {
                    derivedBranchKey = routed.branchValue;
                }
            }
        }

        if (routeTarget === '__submit__') {
            break;
        }
        if (routeTarget && byId.has(routeTarget)) {
            currentIndex = byId.get(routeTarget);
            continue;
        }

        // Check section-level "After this section" action
        if (sec.afterSectionAction === 'submit') {
            break;
        }
        if (sec.afterSectionAction === 'goto' && sec.afterSectionTarget && byId.has(sec.afterSectionTarget)) {
            currentIndex = byId.get(sec.afterSectionTarget);
            continue;
        }

        currentIndex = findNextEligibleIndex(currentIndex, derivedBranchKey);
    }

    return { sections: pathSections, derivedBranchKey };
}

function validateSubmissionAnswers(schema, rawAnswers, explicitBranchKey = null) {
    if (!rawAnswers || typeof rawAnswers !== 'object' || Array.isArray(rawAnswers)) {
        return { error: 'Answers payload must be an object.' };
    }

    const branchQuestionId = schema.branchQuestionId || null;
    let initialBranchKey = null;
    if (branchQuestionId && typeof rawAnswers[branchQuestionId] === 'string' && rawAnswers[branchQuestionId].trim()) {
        initialBranchKey = rawAnswers[branchQuestionId].trim();
    } else if (typeof explicitBranchKey === 'string' && explicitBranchKey.trim()) {
        initialBranchKey = explicitBranchKey.trim();
    }

    const { sections: activeSections, derivedBranchKey } = computeVisitedSections(schema, rawAnswers, initialBranchKey);
    const branchKey = initialBranchKey || derivedBranchKey || null;

    const cleanedAnswers = {};
    const missingFields = [];

    for (const section of activeSections) {
        for (const q of section.questions || []) {
            if (q.type === 'image_block') continue;
            if (!evaluateQuestionCondition(q, rawAnswers)) continue;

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
                if (q.optionSource === 'active_sites' && selected.length > 0) {
                    const allowedSet = new Set(
                        (Array.isArray(q.options) ? q.options : [])
                            .map(normalizeOption)
                            .filter(Boolean)
                            .map(opt => opt.value)
                    );
                    const otherAllowed = Boolean(q.allowOther || allowedSet.has('Other'));
                    const invalidChoice = selected.find(
                        item => !allowedSet.has(item) && !(otherAllowed && item.toLowerCase() === 'other')
                    );
                    if (invalidChoice) {
                        missingFields.push({
                            id: q.id,
                            label: q.label,
                            reason: `Invalid site selection "${invalidChoice}". Please choose an active FOG site.`
                        });
                    }
                }
                cleanedAnswers[q.id] = selected;
                if (q.allowOther && otherText) {
                    cleanedAnswers[otherKey] = otherText;
                }
            } else if (q.type === 'radio' || q.type === 'dropdown') {
                const chosen = sanitizeAnswerText(rawVal, 400);
                if (q.required && !chosen && !otherText) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'Please select an option.' });
                } else if (chosen && q.optionSource === 'active_sites') {
                    const allowedSet = new Set(
                        (Array.isArray(q.options) ? q.options : [])
                            .map(normalizeOption)
                            .filter(Boolean)
                            .map(opt => opt.value)
                    );
                    const otherAllowed = Boolean(q.allowOther || allowedSet.has('Other'));
                    const isValid = allowedSet.has(chosen) || (otherAllowed && chosen.toLowerCase() === 'other');
                    if (!isValid) {
                        missingFields.push({
                            id: q.id,
                            label: q.label,
                            reason: `Invalid site selection "${chosen}". Please choose an active FOG site.`
                        });
                    }
                }
                if (chosen) cleanedAnswers[q.id] = chosen;
                if (q.allowOther && otherText) cleanedAnswers[otherKey] = otherText;
            } else if (q.type === 'scale') {
                const chosen = sanitizeAnswerText(rawVal, 40);
                const minVal = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
                const maxVal = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
                if (q.required && !chosen) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'Please select a scale value.' });
                } else if (chosen) {
                    const num = Number(chosen);
                    if (!Number.isInteger(num) || num < minVal || num > maxVal) {
                        missingFields.push({ id: q.id, label: q.label, reason: `Please choose a number from ${minVal} to ${maxVal}.` });
                    } else {
                        cleanedAnswers[q.id] = String(num);
                    }
                }
            } else if (q.type === 'rating') {
                const chosen = sanitizeAnswerText(rawVal, 10);
                if (q.required && !chosen) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'Please choose a star rating.' });
                } else if (chosen) {
                    const num = Number(chosen);
                    if (!Number.isInteger(num) || num < 1 || num > 5) {
                        missingFields.push({ id: q.id, label: q.label, reason: 'Rating must be between 1 and 5 stars.' });
                    } else {
                        cleanedAnswers[q.id] = String(num);
                    }
                }
            } else if (q.type === 'email') {
                const text = sanitizeAnswerText(rawVal, 254);
                if (q.required && !text) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'This field is required.' });
                } else if (text && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'Please enter a valid email address.' });
                }
                if (text) cleanedAnswers[q.id] = text;
            } else if (q.type === 'phone') {
                const text = sanitizeAnswerText(rawVal, 40);
                if (q.required && !text) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'This field is required.' });
                }
                if (text) cleanedAnswers[q.id] = text;
            } else if (q.type === 'date' || q.type === 'time') {
                const text = sanitizeAnswerText(rawVal, 40);
                if (q.required && !text) {
                    missingFields.push({ id: q.id, label: q.label, reason: 'This field is required.' });
                }
                if (text) cleanedAnswers[q.id] = text;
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

function humanizeBranchKey(key) {
    if (!key) return 'General';
    if (WELL_KNOWN_BRANCH_LABELS[key]) return WELL_KNOWN_BRANCH_LABELS[key];
    return String(key)
        .replace(/[_-]+/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .trim();
}

function buildBranchLabelMap(schema, allQuestions) {
    const branchLabels = new Map();
    // 1. Primary branch question options if set
    if (schema.branchQuestionId) {
        const branchQ = allQuestions.find(q => q.id === schema.branchQuestionId);
        if (branchQ && Array.isArray(branchQ.options)) {
            for (const rawOpt of branchQ.options) {
                const norm = normalizeOption(rawOpt);
                if (norm) branchLabels.set(norm.value, norm.label);
            }
        }
    }
    // 2. Also collect labels from any routing radio/dropdown options
    for (const q of allQuestions) {
        if ((q.type === 'radio' || q.type === 'dropdown') && Array.isArray(q.options)) {
            for (const rawOpt of q.options) {
                const norm = normalizeOption(rawOpt);
                if (norm && (norm.goToSectionId || norm.nextSection) && !branchLabels.has(norm.value)) {
                    branchLabels.set(norm.value, norm.label);
                }
            }
        }
    }
    return branchLabels;
}

function resolveBranchLabel(branchKey, branchLabels) {
    if (!branchKey) return 'General';
    if (branchLabels.has(branchKey)) return branchLabels.get(branchKey);
    return humanizeBranchKey(branchKey);
}

const SHORT_MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatManilaTimelineBucket(isoStr) {
    const ts = Date.parse(isoStr || '');
    if (!Number.isFinite(ts)) return null;
    // Asia/Manila (UTC+8) fixed offset for deterministic date buckets
    const manila = new Date(ts + 8 * 60 * 60 * 1000);
    const y = manila.getUTCFullYear();
    const m = manila.getUTCMonth();
    const d = manila.getUTCDate();
    return {
        date: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        label: `${SHORT_MONTH_NAMES[m]} ${d}`
    };
}

function buildSubmissionTimeline(responses) {
    const countsByDate = new Map();
    const labelsByDate = new Map();
    for (const resp of responses) {
        const bucket = formatManilaTimelineBucket(resp && resp.submitted_at);
        if (!bucket) continue;
        countsByDate.set(bucket.date, (countsByDate.get(bucket.date) || 0) + 1);
        if (!labelsByDate.has(bucket.date)) {
            labelsByDate.set(bucket.date, bucket.label);
        }
    }
    return Array.from(countsByDate.keys())
        .sort((a, b) => a.localeCompare(b))
        .map(date => ({
            date,
            label: labelsByDate.get(date) || date,
            count: countsByDate.get(date) || 0
        }));
}

function countAnsweredQuestions(answers) {
    if (!answers || typeof answers !== 'object') return 0;
    let count = 0;
    for (const [key, val] of Object.entries(answers)) {
        if (key.endsWith('__other')) continue;
        if (Array.isArray(val)) {
            if (val.length > 0) count += 1;
        } else if (val != null && String(val).trim() !== '') {
            count += 1;
        }
    }
    return count;
}

function computeFormAnalytics(form, schema, allResponses, branchFilter = null) {
    const allQuestions = getAllQuestions(schema, { includeDisplayBlocks: false });
    const branchLabels = buildBranchLabelMap(schema, allQuestions);

    const parsedResponses = allResponses.map(row => {
        const answers = safeParseJson(row.answers_json, {}) || {};
        const branchKey = row.branch_key || null;
        return {
            id: row.id,
            youth_id: row.youth_id,
            respondent_name: row.respondent_name || 'Guest',
            branch_key: branchKey,
            branch_label: resolveBranchLabel(branchKey, branchLabels),
            answers,
            answered_count: countAnsweredQuestions(answers),
            submitted_at: row.submitted_at
        };
    });

    const totalResponses = parsedResponses.length;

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
        label: key === 'general' ? 'General' : resolveBranchLabel(key, branchLabels),
        count,
        percentage: totalResponses > 0 ? Math.round((count / totalResponses) * 1000) / 10 : 0
    }));

    const filtered = branchFilter
        ? parsedResponses.filter(r => (r.branch_key || 'general') === branchFilter)
        : parsedResponses;

    const questionAnalytics = allQuestions.map(q => {
        const eligibleResponses = q.branch
            ? filtered.filter(r => r.branch_key === q.branch)
            : filtered;

        if (q.type === 'radio' || q.type === 'checkbox' || q.type === 'dropdown' || q.type === 'scale' || q.type === 'rating') {
            let optionDefs = [];
            if (q.type === 'rating') {
                optionDefs = ['1', '2', '3', '4', '5'].map(v => ({ value: v, label: `${v} ★` }));
            } else if (q.type === 'scale') {
                const sMin = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
                const sMax = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
                if (Array.isArray(q.options) && q.options.length > 0) {
                    optionDefs = q.options.map(normalizeOption).filter(Boolean);
                } else {
                    for (let n = sMin; n <= sMax; n += 1) {
                        optionDefs.push({ value: String(n), label: String(n) });
                    }
                }
            } else {
                optionDefs = (Array.isArray(q.options) ? q.options : []).map(normalizeOption).filter(Boolean);
            }

            const countMap = new Map(optionDefs.map(o => [o.value, 0]));
            const labelMap = new Map(optionDefs.map(o => [o.value, o.label]));
            const otherResponses = [];
            let answeredCount = 0;
            let numericSum = 0;
            let numericCount = 0;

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
                } else if (val != null && String(val).trim() !== '') {
                    const strVal = String(val).trim();
                    hadAnswer = true;
                    if (!countMap.has(strVal)) {
                        countMap.set(strVal, 0);
                        labelMap.set(strVal, q.type === 'rating' ? `${strVal} ★` : strVal);
                    }
                    countMap.set(strVal, countMap.get(strVal) + 1);
                    if (q.type === 'scale' || q.type === 'rating') {
                        const num = Number(strVal);
                        if (Number.isFinite(num)) {
                            numericSum += num;
                            numericCount += 1;
                        }
                    }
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

            const base = {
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
            if (q.type === 'scale' || q.type === 'rating') {
                base.average = numericCount > 0 ? Math.round((numericSum / numericCount) * 100) / 100 : null;
                if (q.type === 'scale') {
                    base.scaleMin = Number.isFinite(Number(q.scaleMin)) ? Number(q.scaleMin) : 1;
                    base.scaleMax = Number.isFinite(Number(q.scaleMax)) ? Number(q.scaleMax) : 5;
                    if (q.minLabel) base.minLabel = q.minLabel;
                    if (q.maxLabel) base.maxLabel = q.maxLabel;
                } else {
                    base.ratingMax = 5;
                }
            }
            return base;
        }

        const textResponses = [];
        for (const resp of eligibleResponses) {
            const val = resp.answers[q.id];
            if (typeof val === 'string' && val.trim()) {
                textResponses.push({
                    responseId: resp.id,
                    respondentName: resp.respondent_name,
                    branchKey: resp.branch_key,
                    branchLabel: resp.branch_label,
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

    // Clean section & question metadata for the Response Detail Modal
    const sectionMeta = (Array.isArray(schema.sections) ? schema.sections : []).map(sec => ({
        id: sec.id,
        title: sec.title,
        branch: sec.branch || null,
        questions: (sec.questions || [])
            .filter(q => q.type !== 'image_block')
            .map(q => {
                const optionLabelMap = {};
                if (Array.isArray(q.options)) {
                    for (const rawOpt of q.options) {
                        const norm = normalizeOption(rawOpt);
                        if (norm) optionLabelMap[norm.value] = norm.label;
                    }
                }
                return {
                    id: q.id,
                    type: q.type,
                    label: q.label,
                    allowOther: Boolean(q.allowOther),
                    scaleMin: q.scaleMin,
                    scaleMax: q.scaleMax,
                    optionLabels: optionLabelMap
                };
            })
    }));

    const timeline = buildSubmissionTimeline(filtered);

    return {
        form: {
            id: form.id,
            slug: form.slug,
            title: form.title,
            description: form.description,
            status: form.status,
            allow_public: Number(form.allow_public) === 1,
            themeColor: normalizeThemeColor(schema.themeColor)
        },
        totalResponses,
        filteredResponsesCount: filtered.length,
        branchFilter: branchFilter || null,
        branchBreakdown,
        timeline,
        sections: sectionMeta,
        questions: questionAnalytics,
        responses: filtered
    };
}

function verifyImageMagicBytes(buffer, mime) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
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
    const isJpeg =
        buffer.length >= 3 &&
        buffer[0] === 0xFF &&
        buffer[1] === 0xD8 &&
        buffer[2] === 0xFF;
    const isWebp =
        buffer.length >= 12 &&
        buffer.toString('ascii', 0, 4) === 'RIFF' &&
        buffer.toString('ascii', 8, 12) === 'WEBP';
    const isGif =
        buffer.length >= 6 &&
        (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a');

    if (mime === 'image/png') return isPng;
    if (mime === 'image/jpeg' || mime === 'image/jpg') return isJpeg;
    if (mime === 'image/webp') return isWebp;
    if (mime === 'image/gif') return isGif;
    return false;
}

function validateImageFilenameExtension(filename) {
    if (!filename || typeof filename !== 'string') return true;
    const base = path.basename(filename.trim());
    const dotIdx = base.lastIndexOf('.');
    if (dotIdx <= 0 || dotIdx === base.length - 1) return false;
    const ext = base.slice(dotIdx + 1).toLowerCase();
    return ALLOWED_IMAGE_EXTENSIONS.has(ext);
}

function parseMultipartSingleFile(rawBuffer, boundary) {
    const boundaryBuf = Buffer.from(`--${boundary}`);
    let cursor = rawBuffer.indexOf(boundaryBuf);
    if (cursor === -1) return null;

    while (cursor !== -1) {
        const partStart = cursor + boundaryBuf.length;
        // Ending boundary `--`
        if (rawBuffer[partStart] === 0x2D && rawBuffer[partStart + 1] === 0x2D) break;
        const headerStart = rawBuffer[partStart] === 0x0D && rawBuffer[partStart + 1] === 0x0A
            ? partStart + 2
            : partStart;
        const headerEnd = rawBuffer.indexOf(Buffer.from('\r\n\r\n'), headerStart);
        if (headerEnd === -1) break;
        const nextBoundary = rawBuffer.indexOf(boundaryBuf, headerEnd + 4);
        if (nextBoundary === -1) break;

        const headerText = rawBuffer.slice(headerStart, headerEnd).toString('utf8');
        // Strip trailing \r\n before next boundary
        let bodyEnd = nextBoundary;
        if (bodyEnd >= 2 && rawBuffer[bodyEnd - 2] === 0x0D && rawBuffer[bodyEnd - 1] === 0x0A) {
            bodyEnd -= 2;
        }
        const filenameMatch = /filename="([^"]*)"/i.exec(headerText);
        if (filenameMatch) {
            const contentTypeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headerText);
            return {
                filename: filenameMatch[1] || '',
                mime: contentTypeMatch ? contentTypeMatch[1].trim().toLowerCase() : '',
                buffer: rawBuffer.slice(headerEnd + 4, bodyEnd)
            };
        }
        cursor = nextBoundary;
    }
    return null;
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
                const err = new Error('Uploaded image exceeds the 5 MB size limit.');
                err.statusCode = 413;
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

function checkScheduleWindow(schema) {
    const now = Date.now();
    if (schema && schema.openAt) {
        const openTs = Date.parse(schema.openAt);
        if (Number.isFinite(openTs) && now < openTs) {
            return { open: false, reason: 'This form is not open for responses yet.' };
        }
    }
    if (schema && schema.closeAt) {
        const closeTs = Date.parse(schema.closeAt);
        if (Number.isFinite(closeTs) && now > closeTs) {
            return { open: false, reason: 'This form has closed and is no longer accepting responses.' };
        }
    }
    return { open: true };
}

function mountFogFormsRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        loadOptionalAuthorizationContext,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        logActivity,
        publicDir,
        idempotencyMiddleware
    } = deps;

    const formSubmitIdempotencyGuard = typeof idempotencyMiddleware === 'function'
        ? idempotencyMiddleware
        : ((req, res, next) => next());

    const resolvedPublicDir = publicDir || path.resolve(__dirname, '..', 'public');
    const formsUploadDir = path.join(resolvedPublicDir, 'uploads', 'forms');

    const submitRateBuckets = new Map();
    const lookupRateBuckets = new Map();
    const rateCleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [ip, timestamps] of submitRateBuckets) {
            const fresh = timestamps.filter(ts => now - ts < FORM_SUBMIT_RATE_WINDOW_MS);
            if (fresh.length === 0) submitRateBuckets.delete(ip);
            else submitRateBuckets.set(ip, fresh);
        }
        for (const [ip, timestamps] of lookupRateBuckets) {
            const fresh = timestamps.filter(ts => now - ts < FORM_LOOKUP_RATE_WINDOW_MS);
            if (fresh.length === 0) lookupRateBuckets.delete(ip);
            else lookupRateBuckets.set(ip, fresh);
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

    function checkLookupRateLimit(req) {
        const ip = (req.ip || (req.socket && req.socket.remoteAddress) || 'unknown').toString();
        const now = Date.now();
        const existing = lookupRateBuckets.get(ip) || [];
        const fresh = existing.filter(ts => now - ts < FORM_LOOKUP_RATE_WINDOW_MS);
        if (fresh.length >= FORM_LOOKUP_RATE_LIMIT) {
            lookupRateBuckets.set(ip, fresh);
            return false;
        }
        if (!lookupRateBuckets.has(ip) && lookupRateBuckets.size >= FORM_LOOKUP_MAX_IP_KEYS) {
            const oldestKey = lookupRateBuckets.keys().next().value;
            if (oldestKey) lookupRateBuckets.delete(oldestKey);
        }
        fresh.push(now);
        lookupRateBuckets.set(ip, fresh);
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

    // 2A. Public Form 3-Letter Non-PII Member Lookup: GET /api/forms/public/:slug/member-lookup?q=...
    app.get('/api/forms/public/:slug/member-lookup', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            if (!checkLookupRateLimit(req)) {
                return res.status(429).json({
                    success: false,
                    error: 'Too many lookup requests. Please wait a moment and try again.'
                });
            }

            const rawSlug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
            if (!isValidSlugParam(rawSlug)) {
                return res.status(400).json({ success: false, error: 'Invalid form slug.' });
            }

            const form = await dbGet(
                db,
                `SELECT id, slug, status, allow_public, schema_json FROM fog_forms WHERE slug = ?`,
                [rawSlug]
            );
            if (!form) {
                return res.status(404).json({ success: false, error: 'Form not found.' });
            }
            if (form.status !== 'active') {
                return res.status(403).json({
                    success: false,
                    error: 'This form is not currently accepting responses.'
                });
            }
            if (Number(form.allow_public) !== 1) {
                return res.status(403).json({
                    success: false,
                    error: 'Public member lookup is not enabled for this form.'
                });
            }

            const schema = safeParseJson(form.schema_json, null);
            const schedule = checkScheduleWindow(schema);
            if (!schedule.open) {
                return res.status(403).json({
                    success: false,
                    error: schedule.reason
                });
            }

            const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
            const trimmedQuery = rawQuery.trim().slice(0, 100);
            if (trimmedQuery.length < 3) {
                return res.json({ success: true, matches: [] });
            }

            const normalizedQuery = trimmedQuery.toLowerCase().replace(/\s+/g, ' ');
            const tokens = normalizedQuery.split(' ').filter(Boolean).slice(0, 6);
            if (tokens.length === 0) {
                return res.json({ success: true, matches: [] });
            }

            const whereClauses = [`name IS NOT NULL`, `TRIM(name) != ''`];
            const params = [];
            for (const token of tokens) {
                whereClauses.push(`LOWER(name) LIKE ? ESCAPE '\\'`);
                params.push(`%${escapeSqlLikePattern(token)}%`);
            }

            const escapedFull = escapeSqlLikePattern(normalizedQuery);
            const prefixPattern = `${escapedFull}%`;
            const containsPattern = `%${escapedFull}%`;
            params.push(prefixPattern, containsPattern);

            const rows = await dbAll(
                db,
                `SELECT id, name
                 FROM youth
                 WHERE ${whereClauses.join(' AND ')}
                 ORDER BY
                    CASE
                        WHEN LOWER(name) LIKE ? ESCAPE '\\' THEN 0
                        WHEN LOWER(name) LIKE ? ESCAPE '\\' THEN 1
                        ELSE 2
                    END ASC,
                    LOWER(name) ASC,
                    id ASC
                 LIMIT ${FORM_LOOKUP_MAX_RESULTS}`,
                params
            );

            // Strictly non-PII payload: ONLY { id, full_name }
            const matches = rows.map(row => ({
                id: Number(row.id),
                full_name: String(row.name || '').trim()
            }));

            return res.json({ success: true, matches });
        } catch (error) {
            console.error('[FOG Forms] GET /api/forms/public/:slug/member-lookup error:', error);
            return res.status(500).json({ success: false, error: 'Unable to look up member profiles.' });
        }
    });

    // 2. Public/Member form definition fetch: GET /api/forms/public/:slug & GET /api/public/forms/:slug
    async function handleGetPublicForm(req, res) {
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

            const rawSchema = safeParseJson(form.schema_json, { version: 2, sections: [] });
            const schema = await hydrateSchemaActiveSites(db, rawSchema);
            if (!isLeader) {
                const schedule = checkScheduleWindow(schema);
                if (!schedule.open) {
                    return res.status(403).json({
                        success: false,
                        error: schedule.reason,
                        status: 'scheduled'
                    });
                }
            }

            let alreadySubmitted = false;
            if (schema && schema.oneResponsePerUser && auth && Number.isSafeInteger(auth.youthId) && auth.youthId > 0) {
                const existingResp = await dbGet(
                    db,
                    `SELECT id FROM fog_form_responses WHERE form_id = ? AND youth_id = ? LIMIT 1`,
                    [form.id, auth.youthId]
                );
                alreadySubmitted = Boolean(existingResp);
            }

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
                    alreadySubmitted,
                    schema
                }
            });
        } catch (error) {
            console.error('[FOG Forms] GET public form error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load form.' });
        }
    }

    app.get('/api/forms/public/:slug', handleGetPublicForm);
    app.get('/api/public/forms/:slug', handleGetPublicForm);

    // 3. Submit response: POST /api/forms/:slug/submit & POST /api/forms/public/:slug/submit
    async function handleFormSubmit(req, res) {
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

            const rawSchema = safeParseJson(form.schema_json, null);
            if (!rawSchema) {
                return res.status(500).json({ success: false, error: 'Form schema is invalid.' });
            }
            const schema = await hydrateSchemaActiveSites(db, rawSchema);

            // Enforce openAt / closeAt schedule
            const schedule = checkScheduleWindow(schema);
            if (!schedule.open) {
                return res.status(403).json({
                    success: false,
                    error: schedule.reason
                });
            }

            let youthId = null;
            if (auth) {
                if (Number.isSafeInteger(auth.youthId) && auth.youthId > 0) {
                    youthId = auth.youthId;
                } else if (Number.isSafeInteger(auth.userId) && auth.userId > 0) {
                    const userRow = await dbGet(db, `SELECT youth_id FROM users WHERE id = ?`, [auth.userId]);
                    const linkedYouthId = userRow ? parsePositiveInt(userRow.youth_id) : null;
                    if (linkedYouthId) youthId = linkedYouthId;
                }
            }

            // Enforce oneResponsePerUser when logged in
            if (schema.oneResponsePerUser && youthId) {
                const duplicate = await dbGet(
                    db,
                    `SELECT id FROM fog_form_responses WHERE form_id = ? AND youth_id = ? LIMIT 1`,
                    [form.id, youthId]
                );
                if (duplicate) {
                    return res.status(409).json({
                        success: false,
                        error: 'You have already submitted a response for this form.'
                    });
                }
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

            const fullNameQuestion = findFullNameQuestion(schema);
            const submittedFullName = fullNameQuestion
                ? sanitizeAnswerText(validation.answers[fullNameQuestion.id], 200)
                : sanitizeAnswerText(
                    validation.answers.full_name ||
                    validation.answers.respondent_name ||
                    (req.body && req.body.respondent_name) ||
                    '',
                    200
                );

            let verifiedGuestYouthName = '';
            if (!auth) {
                const selectedYouthId = parsePositiveInt(req.body && req.body.selected_youth_id);
                if (selectedYouthId && submittedFullName) {
                    const youthRow = await dbGet(db, `SELECT id, name FROM youth WHERE id = ?`, [selectedYouthId]);
                    if (
                        youthRow &&
                        youthRow.name &&
                        normalizeComparableName(submittedFullName) === normalizeComparableName(youthRow.name)
                    ) {
                        youthId = Number(youthRow.id);
                        verifiedGuestYouthName = sanitizeAnswerText(youthRow.name, 200);
                    } else {
                        youthId = null;
                    }
                } else {
                    youthId = null;
                }

                // Enforce oneResponsePerUser for verified public member links
                if (schema.oneResponsePerUser && youthId) {
                    const duplicate = await dbGet(
                        db,
                        `SELECT id FROM fog_form_responses WHERE form_id = ? AND youth_id = ? LIMIT 1`,
                        [form.id, youthId]
                    );
                    if (duplicate) {
                        return res.status(409).json({
                            success: false,
                            error: 'You have already submitted a response for this form.'
                        });
                    }
                }
            }

            const respondentName = sanitizeAnswerText(
                verifiedGuestYouthName ||
                submittedFullName ||
                (req.body && req.body.respondent_name) ||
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
            console.error('[FOG Forms] POST form submit error:', error);
            return res.status(500).json({ success: false, error: 'Unable to submit form response.' });
        }
    }

    app.post('/api/forms/:slug/submit', formSubmitIdempotencyGuard, handleFormSubmit);
    app.post('/api/forms/public/:slug/submit', formSubmitIdempotencyGuard, handleFormSubmit);
    app.post('/api/public/forms/:slug/submit', formSubmitIdempotencyGuard, handleFormSubmit);

    // 3B. Leader: Upload banner or question image: POST /api/forms/upload-image
    app.post(
        '/api/forms/upload-image',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const contentType = String(req.headers['content-type'] || '').toLowerCase();
                let mime = '';
                let filename = '';
                let buffer = null;

                if (contentType.startsWith('multipart/form-data')) {
                    const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(req.headers['content-type'] || '');
                    const boundary = boundaryMatch ? (boundaryMatch[1] || boundaryMatch[2]) : '';
                    if (!boundary) {
                        return res.status(400).json({ success: false, error: 'Invalid multipart upload boundary.' });
                    }
                    const rawBody = await readRawRequestBody(req, FORM_IMAGE_MAX_BYTES + 256 * 1024);
                    const filePart = parseMultipartSingleFile(rawBody, boundary);
                    if (!filePart || !filePart.buffer || filePart.buffer.length === 0) {
                        return res.status(400).json({ success: false, error: 'Image file is required.' });
                    }
                    mime = filePart.mime;
                    filename = filePart.filename;
                    buffer = filePart.buffer;
                } else {
                    const body = req.body || {};
                    filename = typeof body.filename === 'string' ? body.filename : '';
                    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : (typeof body.image === 'string' ? body.image : '');
                    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
                    if (!match) {
                        return res.status(400).json({
                            success: false,
                            error: 'Invalid image payload. Only PNG, JPG, WebP, or GIF images are allowed.'
                        });
                    }
                    mime = match[1].trim().toLowerCase();
                    buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
                }

                if (filename && !validateImageFilenameExtension(filename)) {
                    return res.status(400).json({
                        success: false,
                        error: 'Unsupported file type. Only PNG, JPG, JPEG, WebP, and GIF images are allowed.'
                    });
                }

                const ext = ALLOWED_IMAGE_MIMES.get(mime);
                if (!ext) {
                    return res.status(400).json({
                        success: false,
                        error: 'Unsupported image MIME type. Only PNG, JPG, WebP, and GIF images are allowed.'
                    });
                }

                if (!buffer || buffer.length === 0) {
                    return res.status(400).json({ success: false, error: 'Image file is empty.' });
                }
                if (buffer.length > FORM_IMAGE_MAX_BYTES) {
                    return res.status(413).json({ success: false, error: 'Image exceeds the 5 MB upload limit.' });
                }
                if (!verifyImageMagicBytes(buffer, mime)) {
                    return res.status(400).json({
                        success: false,
                        error: 'File contents do not match a valid PNG, JPG, WebP, or GIF image.'
                    });
                }

                await fsp.mkdir(formsUploadDir, { recursive: true });
                const safeFilename = `form-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;
                const targetPath = path.join(formsUploadDir, safeFilename);
                await fsp.writeFile(targetPath, buffer);

                const publicUrl = `/uploads/forms/${safeFilename}`;
                logActivity(
                    getCanonicalAuditActor(req.auth),
                    'FOG_FORM_IMAGE_UPLOADED',
                    `Uploaded FOG Forms image ${safeFilename} (${buffer.length} bytes)`
                );

                return res.status(200).json({
                    success: true,
                    url: publicUrl
                });
            } catch (error) {
                if (error && error.statusCode === 413) {
                    return res.status(413).json({ success: false, error: error.message });
                }
                console.error('[FOG Forms] POST /api/forms/upload-image error:', error);
                return res.status(500).json({ success: false, error: 'Unable to upload image.' });
            }
        }
    );

    // 3B. Member Form Participations (Metadata-Only Badges — Strict RBAC): GET /api/forms/member/:youthId/participations
    app.get(
        '/api/forms/member/:youthId/participations',
        (req, res, next) => authorizeRequest(req, res, next),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const targetYouthId = parsePositiveInt(req.params.youthId);
                if (!targetYouthId) {
                    return res.status(400).json({ success: false, error: 'Invalid member ID.' });
                }

                const auth = req.auth;
                const callerYouthId = parsePositiveInt(auth && auth.youthId);
                let allowed = Boolean(
                    (callerYouthId && callerYouthId === targetYouthId) ||
                    isStrongAdmin(auth) ||
                    authorizationHasPermission(auth, 'access_directory') ||
                    authorizationHasPermission(auth, 'access_forms') ||
                    authorizationHasPermission(auth, 'access_shepherd_lead')
                );

                if (!allowed) {
                    allowed = await hasEmberCareScopeForYouth(db, auth, targetYouthId, {
                        authorizationHasPermission
                    });
                }

                if (!allowed) {
                    return res.status(403).json({
                        success: false,
                        error: 'You do not have permission to view this member’s form participations.'
                    });
                }

                const forms = await loadMemberFormParticipations(db, targetYouthId);
                return res.json({
                    success: true,
                    youth_id: targetYouthId,
                    forms
                });
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms/member/:youthId/participations error:', error);
                return res.status(500).json({
                    success: false,
                    error: 'Unable to load member form participations.'
                });
            }
        }
    );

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
                const forms = await Promise.all(rows.map(async row => {
                    const parsedSchema = safeParseJson(row.schema_json, { version: 2, sections: [] });
                    const hydratedSchema = await hydrateSchemaActiveSites(db, parsedSchema);
                    return {
                        id: row.id,
                        slug: row.slug,
                        title: row.title,
                        description: row.description || '',
                        confirmation_message: row.confirmation_message || '',
                        status: row.status,
                        allow_public: Number(row.allow_public) === 1,
                        schema: hydratedSchema,
                        response_count: Number(row.response_count || 0),
                        last_response_at: row.last_response_at || null,
                        created_by: row.created_by,
                        created_at: row.created_at,
                        updated_at: row.updated_at
                    };
                }));
                return res.json({ success: true, forms });
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms error:', error);
                return res.status(500).json({ success: false, error: 'Unable to list forms.' });
            }
        }
    );

    // 4B. Leader: Fetch single form with live hydrated dynamic sites: GET /api/forms/:id
    app.get(
        '/api/forms/:id',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const formId = parsePositiveInt(req.params.id);
                if (!formId) return res.status(400).json({ success: false, error: 'Invalid form ID.' });
                const row = await dbGet(db, `SELECT * FROM fog_forms WHERE id = ?`, [formId]);
                if (!row) return res.status(404).json({ success: false, error: 'Form not found.' });
                const parsedSchema = safeParseJson(row.schema_json, { version: 2, sections: [] });
                const hydratedSchema = await hydrateSchemaActiveSites(db, parsedSchema);
                return res.json({
                    success: true,
                    form: {
                        id: row.id,
                        slug: row.slug,
                        title: row.title,
                        description: row.description || '',
                        confirmation_message: row.confirmation_message || '',
                        status: row.status,
                        allow_public: Number(row.allow_public) === 1,
                        schema: hydratedSchema,
                        created_by: row.created_by,
                        created_at: row.created_at,
                        updated_at: row.updated_at
                    }
                });
            } catch (error) {
                console.error('[FOG Forms] GET /api/forms/:id error:', error);
                return res.status(500).json({ success: false, error: 'Unable to load form.' });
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

                let normalizedSchema = safeParseJson(existing.schema_json, { version: 2, sections: [] });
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

                const rawSchema = safeParseJson(form.schema_json, { version: 2, sections: [] });
                const schema = await hydrateSchemaActiveSites(db, rawSchema);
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

    // 7B. Leader: Delete single response: DELETE /api/forms/:id/responses/:responseId
    app.delete(
        '/api/forms/:id/responses/:responseId',
        (req, res, next) => authorizeRequest(req, res, next, hasFormsLeaderPermission),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const formId = parsePositiveInt(req.params.id);
                const responseId = parsePositiveInt(req.params.responseId);
                if (!formId || !responseId) {
                    return res.status(400).json({ success: false, error: 'Invalid form or response ID.' });
                }
                const existing = await dbGet(
                    db,
                    `SELECT id, respondent_name FROM fog_form_responses WHERE id = ? AND form_id = ?`,
                    [responseId, formId]
                );
                if (!existing) {
                    return res.status(404).json({ success: false, error: 'Form response not found.' });
                }
                await dbRun(
                    db,
                    `DELETE FROM fog_form_responses WHERE id = ? AND form_id = ?`,
                    [responseId, formId]
                );
                logActivity(
                    getCanonicalAuditActor(req.auth),
                    'FOG_FORM_RESPONSE_DELETED',
                    `Deleted response #${responseId} (${existing.respondent_name || 'Guest'}) from FOG Form #${formId}`
                );
                return res.json({ success: true, deletedId: responseId });
            } catch (error) {
                console.error('[FOG Forms] DELETE /api/forms/:id/responses/:responseId error:', error);
                return res.status(500).json({ success: false, error: 'Unable to delete form response.' });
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

                const rawSchema = safeParseJson(form.schema_json, { version: 2, sections: [] });
                const schema = await hydrateSchemaActiveSites(db, rawSchema);
                const questions = getAllQuestions(schema, { includeDisplayBlocks: false });
                const branchLabels = buildBranchLabelMap(schema, questions);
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
                        row.branch_key ? resolveBranchLabel(row.branch_key, branchLabels) : '',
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
    SAFE_THEME_COLORS,
    VALID_QUESTION_TYPES,
    neutralizeCsvCell,
    evaluateQuestionCondition,
    computeVisitedSections,
    validateSubmissionAnswers,
    validateAndNormalizeSchema,
    computeFormAnalytics,
    loadActiveSitesForForms,
    hydrateSchemaActiveSites,
    mountFogFormsRoutes
};
