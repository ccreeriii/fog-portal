'use strict';

const { getManilaTimestampString } = require('../lib/embercare-roles-schema');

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

function safeParseJson(raw, fallback = null) {
    if (typeof raw !== 'string') return fallback;
    try {
        return JSON.parse(raw);
    } catch {
        return fallback;
    }
}

function normalizeName(str) {
    return String(str == null ? '' : str)
        .trim()
        .replace(/\s+/g, ' ')
        .toLowerCase();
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

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes (""),
 * and embedded newlines inside quoted values.
 */
function parseCsvText(rawText) {
    if (typeof rawText !== 'string') return [];
    const text = rawText.replace(/^\uFEFF/, '');
    const records = [];
    let currentRow = [];
    let currentField = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        const next = text[i + 1];

        if (inQuotes) {
            if (ch === '"') {
                if (next === '"') {
                    currentField += '"';
                    i += 1;
                } else {
                    inQuotes = false;
                }
            } else {
                currentField += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            currentRow.push(currentField);
            currentField = '';
        } else if (ch === '\r') {
            if (next === '\n') i += 1;
            currentRow.push(currentField);
            records.push(currentRow);
            currentRow = [];
            currentField = '';
        } else if (ch === '\n') {
            currentRow.push(currentField);
            records.push(currentRow);
            currentRow = [];
            currentField = '';
        } else {
            currentField += ch;
        }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
        currentRow.push(currentField);
        records.push(currentRow);
    }

    return records.filter(row => row.some(cell => String(cell || '').trim().length > 0));
}

function normalizeTemplateRoles(rawRoles) {
    if (!Array.isArray(rawRoles) || rawRoles.length === 0) {
        return { error: 'Template must include at least one role.' };
    }
    if (rawRoles.length > 50) {
        return { error: 'Template cannot exceed 50 role slots.' };
    }
    const clean = [];
    for (let i = 0; i < rawRoles.length; i += 1) {
        const item = rawRoles[i];
        if (!item || typeof item !== 'object') {
            return { error: `Role slot #${i + 1} is invalid.` };
        }
        const roleName = typeof item.role_name === 'string' ? item.role_name.trim().slice(0, 100) : '';
        if (!roleName) {
            return { error: `Role slot #${i + 1} requires a role_name.` };
        }
        const subRole = typeof item.sub_role === 'string' ? item.sub_role.trim().slice(0, 100) : '';
        const defaultYouthId = item.default_youth_id != null && item.default_youth_id !== ''
            ? parsePositiveInt(item.default_youth_id)
            : null;
        const entry = { role_name: roleName, sub_role: subRole };
        if (defaultYouthId) entry.default_youth_id = defaultYouthId;
        clean.push(entry);
    }
    return { roles: clean };
}

function findYouthMatches(inputName, youthList) {
    const normInput = normalizeName(inputName);
    if (!normInput) {
        return { matchType: 'none', matches: [], suggestions: [] };
    }

    // 1. Exact case-insensitive match
    const exactMatches = youthList.filter(y => y.normName === normInput);
    if (exactMatches.length === 1) {
        return { matchType: 'exact', matches: exactMatches, suggestions: [] };
    }
    if (exactMatches.length > 1) {
        return {
            matchType: 'ambiguous',
            matches: exactMatches,
            suggestions: exactMatches.slice(0, 6).map(y => ({ youth_id: y.id, name: y.name }))
        };
    }

    // 2. Prefix or all-tokens match
    const tokens = normInput.split(' ').filter(Boolean);
    const prefixOrTokenMatches = youthList.filter(y => {
        if (y.normName.startsWith(normInput)) return true;
        if (tokens.length > 0 && tokens.every(tok => y.normName.includes(tok))) return true;
        return false;
    });

    if (prefixOrTokenMatches.length === 1) {
        return {
            matchType: 'fuzzy_unique',
            matches: prefixOrTokenMatches,
            suggestions: prefixOrTokenMatches.map(y => ({ youth_id: y.id, name: y.name }))
        };
    }
    if (prefixOrTokenMatches.length > 1) {
        return {
            matchType: 'ambiguous',
            matches: prefixOrTokenMatches,
            suggestions: prefixOrTokenMatches.slice(0, 6).map(y => ({ youth_id: y.id, name: y.name }))
        };
    }

    // 3. Soft suggestions for typos (any shared token >= 2 chars)
    const softSuggestions = youthList
        .filter(y => tokens.some(tok => tok.length >= 2 && y.normName.includes(tok)))
        .slice(0, 6)
        .map(y => ({ youth_id: y.id, name: y.name }));

    return { matchType: 'unmatched', matches: [], suggestions: softSuggestions };
}

function mountEventRolesBulkRoutes(app, deps) {
    const {
        db,
        requireAuth,
        authorizeRequest,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getCanonicalDisplayActor,
        getManilaTime,
        logActivity,
        pushToUser
    } = deps;

    const withImmediateTransaction = createTransactionRunner(db);
    const manilaTimestampFn = typeof getManilaTime === 'function'
        ? getManilaTime
        : () => getManilaTimestampString();

    function canManageEventRoles(auth) {
        return Boolean(
            isStrongAdmin(auth) ||
            authorizationHasPermission(auth, 'add_entries') ||
            authorizationHasPermission(auth, 'edit_entries') ||
            authorizationHasPermission(auth, 'access_events')
        );
    }

    function safePushRoleNotification(youthId, roleName, eventName) {
        if (typeof pushToUser !== 'function') return;
        try {
            pushToUser(
                youthId,
                '🎭 New Event Role!',
                `You've been assigned as ${roleName} for ${eventName}. Check your profile to accept!`
            );
        } catch (err) {
            // Non-blocking notification failure
        }
    }

    // 1. GET /api/event-roles/templates
    app.get('/api/event-roles/templates', requireAuth, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rows = await dbAll(
                db,
                `SELECT id, name, description, roles_json, created_by, created_at
                 FROM event_role_templates
                 ORDER BY id ASC`
            );
            const templates = rows.map(row => ({
                id: row.id,
                name: row.name,
                description: row.description || '',
                roles: Array.isArray(safeParseJson(row.roles_json, [])) ? safeParseJson(row.roles_json, []) : [],
                created_by: row.created_by || 'System',
                created_at: row.created_at
            }));
            return res.json({ success: true, templates });
        } catch (error) {
            console.error('[EventRolesBulk] GET /api/event-roles/templates error:', error);
            return res.status(500).json({ success: false, error: 'Unable to load role templates.' });
        }
    });

    // 2. POST /api/event-roles/templates
    app.post(
        '/api/event-roles/templates',
        (req, res, next) => authorizeRequest(req, res, next, canManageEventRoles),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : '';
                if (!name || name.length < 2) {
                    return res.status(400).json({
                        success: false,
                        error: 'Template name is required (at least 2 characters).'
                    });
                }
                const description = typeof body.description === 'string'
                    ? body.description.trim().slice(0, 300)
                    : '';

                let rawRoles = body.roles;
                if (!Array.isArray(rawRoles) && body.source_event_id != null) {
                    const sourceEventId = parsePositiveInt(body.source_event_id);
                    if (!sourceEventId) {
                        return res.status(400).json({ success: false, error: 'Invalid source_event_id.' });
                    }
                    const eventRoles = await dbAll(
                        db,
                        `SELECT role_name, sub_role, youth_id
                         FROM event_roles
                         WHERE event_id = ?
                         ORDER BY id ASC`,
                        [sourceEventId]
                    );
                    if (eventRoles.length === 0) {
                        return res.status(400).json({
                            success: false,
                            error: 'Source event has no assigned roles to save as a template.'
                        });
                    }
                    rawRoles = eventRoles.map(r => ({
                        role_name: r.role_name,
                        sub_role: r.sub_role || '',
                        default_youth_id: r.youth_id || undefined
                    }));
                }

                const validated = normalizeTemplateRoles(rawRoles);
                if (validated.error) {
                    return res.status(400).json({ success: false, error: validated.error });
                }

                const createdBy = getCanonicalDisplayActor(req) || getCanonicalAuditActor(req) || 'Authorized Leader';
                const auditActor = getCanonicalAuditActor(req) || createdBy;
                const createdAt = manilaTimestampFn();

                const insertRes = await dbRun(
                    db,
                    `INSERT INTO event_role_templates (name, description, roles_json, created_by, created_at)
                     VALUES (?, ?, ?, ?, ?)`,
                    [name, description, JSON.stringify(validated.roles), createdBy, createdAt]
                );

                if (typeof logActivity === 'function') {
                    logActivity(auditActor, 'EVENT_ROLE_TEMPLATE_CREATED', `Created template "${name}" (${validated.roles.length} roles)`);
                }

                return res.status(201).json({
                    success: true,
                    template: {
                        id: insertRes.lastID,
                        name,
                        description,
                        roles: validated.roles,
                        created_by: createdBy,
                        created_at: createdAt
                    }
                });
            } catch (error) {
                if (error && (error.code === 'SQLITE_CONSTRAINT' || String(error.message || '').includes('UNIQUE'))) {
                    return res.status(409).json({
                        success: false,
                        error: 'A template with that name already exists.'
                    });
                }
                console.error('[EventRolesBulk] POST /api/event-roles/templates error:', error);
                return res.status(500).json({ success: false, error: 'Unable to create role template.' });
            }
        }
    );

    // 3. DELETE /api/event-roles/templates/:id
    app.delete(
        '/api/event-roles/templates/:id',
        (req, res, next) => authorizeRequest(req, res, next, canManageEventRoles),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const templateId = parsePositiveInt(req.params.id);
                if (!templateId) {
                    return res.status(400).json({ success: false, error: 'Invalid template ID.' });
                }

                const existing = await dbGet(
                    db,
                    `SELECT id, name FROM event_role_templates WHERE id = ?`,
                    [templateId]
                );
                if (!existing) {
                    return res.status(404).json({ success: false, error: 'Template not found.' });
                }

                await dbRun(db, `DELETE FROM event_role_templates WHERE id = ?`, [templateId]);

                const auditActor = getCanonicalAuditActor(req) || getCanonicalDisplayActor(req) || 'Authorized Leader';
                if (typeof logActivity === 'function') {
                    logActivity(auditActor, 'EVENT_ROLE_TEMPLATE_DELETED', `Deleted template "${existing.name}" (#${templateId})`);
                }

                return res.json({ success: true, deleted: templateId });
            } catch (error) {
                console.error('[EventRolesBulk] DELETE /api/event-roles/templates/:id error:', error);
                return res.status(500).json({ success: false, error: 'Unable to delete role template.' });
            }
        }
    );

    // 4. GET /api/event-roles/csv-template
    app.get('/api/event-roles/csv-template', requireAuth, (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        const rows = [
            ['role_name', 'sub_role', 'member_name'],
            ['Worship Lead', 'Seraphs', 'Juan Dela Cruz'],
            ['Sound & Tech', 'Levites', 'Maria Santos']
        ];
        const csvBody = rows.map(r => r.map(neutralizeCsvCell).join(',')).join('\r\n');
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="fog-event-roles-template.csv"');
        return res.send(`\uFEFF${csvBody}`);
    });

    // 5. POST /api/events/:id/roles/copy-from
    app.post(
        '/api/events/:id/roles/copy-from',
        (req, res, next) => authorizeRequest(req, res, next, canManageEventRoles),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const targetEventId = parsePositiveInt(req.params.id);
                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const sourceEventId = parsePositiveInt(body.source_event_id);
                const previewOnly = Boolean(body.preview_only);

                if (!targetEventId || !sourceEventId) {
                    return res.status(400).json({
                        success: false,
                        error: 'Valid target event ID and source_event_id are required.'
                    });
                }
                if (targetEventId === sourceEventId) {
                    return res.status(400).json({
                        success: false,
                        error: 'Source and target events must be different.'
                    });
                }

                const [targetEvent, sourceEvent] = await Promise.all([
                    dbGet(db, `SELECT id, name, event_date FROM events WHERE id = ?`, [targetEventId]),
                    dbGet(db, `SELECT id, name, event_date FROM events WHERE id = ?`, [sourceEventId])
                ]);
                if (!targetEvent) return res.status(404).json({ success: false, error: 'Target event not found.' });
                if (!sourceEvent) return res.status(404).json({ success: false, error: 'Source event not found.' });

                const [sourceRoles, existingTargetRoles, targetBlockouts] = await Promise.all([
                    dbAll(
                        db,
                        `SELECT er.youth_id, er.role_name, er.sub_role, y.name AS member_name
                         FROM event_roles er
                         JOIN youth y ON y.id = er.youth_id
                         WHERE er.event_id = ?
                         ORDER BY er.id ASC`,
                        [sourceEventId]
                    ),
                    dbAll(
                        db,
                        `SELECT youth_id, role_name FROM event_roles WHERE event_id = ?`,
                        [targetEventId]
                    ),
                    targetEvent.event_date
                        ? dbAll(
                            db,
                            `SELECT youth_id, reason FROM blockout_dates WHERE block_date = ?`,
                            [targetEvent.event_date]
                        )
                        : Promise.resolve([])
                ]);

                const existingKeys = new Set(
                    existingTargetRoles.map(r => `${r.youth_id}::${normalizeName(r.role_name)}`)
                );
                const blockoutByYouth = new Map(
                    targetBlockouts.map(b => [parsePositiveInt(b.youth_id), b.reason || 'Unavailable / Blocked out'])
                );

                const eligible = [];
                const blockoutConflicts = [];
                let skippedDuplicates = 0;

                for (const sr of sourceRoles) {
                    const yid = parsePositiveInt(sr.youth_id);
                    const roleName = String(sr.role_name || '').trim();
                    const subRole = String(sr.sub_role || '').trim();
                    if (!yid || !roleName) continue;

                    const key = `${yid}::${normalizeName(roleName)}`;
                    if (existingKeys.has(key)) {
                        skippedDuplicates += 1;
                        continue;
                    }
                    if (blockoutByYouth.has(yid)) {
                        blockoutConflicts.push({
                            youth_id: yid,
                            name: sr.member_name || `Member #${yid}`,
                            role_name: roleName,
                            sub_role: subRole,
                            reason: blockoutByYouth.get(yid)
                        });
                        continue;
                    }

                    existingKeys.add(key);
                    eligible.push({
                        youth_id: yid,
                        name: sr.member_name || `Member #${yid}`,
                        role_name: roleName,
                        sub_role: subRole
                    });
                }

                if (previewOnly) {
                    return res.json({
                        success: true,
                        preview: true,
                        source_event: sourceEvent,
                        target_event: targetEvent,
                        to_import: eligible,
                        skipped_duplicates: skippedDuplicates,
                        blockout_conflicts: blockoutConflicts
                    });
                }

                const nowStr = manilaTimestampFn();
                const insertedList = [];

                await withImmediateTransaction(async () => {
                    for (const item of eligible) {
                        const resInsert = await dbRun(
                            db,
                            `INSERT OR IGNORE INTO event_roles
                                (event_id, youth_id, role_name, sub_role, assigned_at, status)
                             VALUES (?, ?, ?, ?, ?, 'Pending')`,
                            [targetEventId, item.youth_id, item.role_name, item.sub_role, nowStr]
                        );
                        if (resInsert && resInsert.changes > 0) {
                            insertedList.push(item);
                        } else {
                            skippedDuplicates += 1;
                        }
                    }
                });

                for (const item of insertedList) {
                    safePushRoleNotification(item.youth_id, item.role_name, targetEvent.name);
                }

                const auditActor = getCanonicalAuditActor(req) || getCanonicalDisplayActor(req) || 'Authorized Leader';
                if (typeof logActivity === 'function') {
                    logActivity(
                        auditActor,
                        'EVENT_ROLES_COPIED',
                        `Copied ${insertedList.length} roles from "${sourceEvent.name}" (#${sourceEventId}) to "${targetEvent.name}" (#${targetEventId}); duplicates=${skippedDuplicates}, blockouts=${blockoutConflicts.length}`
                    );
                }

                return res.json({
                    success: true,
                    imported: insertedList.length,
                    skipped_duplicates: skippedDuplicates,
                    blockout_conflicts: blockoutConflicts,
                    roles_added: insertedList
                });
            } catch (error) {
                console.error('[EventRolesBulk] POST /api/events/:id/roles/copy-from error:', error);
                return res.status(500).json({ success: false, error: 'Unable to copy event roles.' });
            }
        }
    );

    // 6. POST /api/events/:id/roles/import-preview (non-mutating preview)
    app.post(
        '/api/events/:id/roles/import-preview',
        (req, res, next) => authorizeRequest(req, res, next, canManageEventRoles),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const targetEventId = parsePositiveInt(req.params.id);
                if (!targetEventId) {
                    return res.status(400).json({ success: false, error: 'Invalid event ID.' });
                }

                const targetEvent = await dbGet(
                    db,
                    `SELECT id, name, event_date FROM events WHERE id = ?`,
                    [targetEventId]
                );
                if (!targetEvent) {
                    return res.status(404).json({ success: false, error: 'Event not found.' });
                }

                const body = req.body && typeof req.body === 'object' ? req.body : {};
                let parsedItems = [];

                if (Array.isArray(body.rows)) {
                    parsedItems = body.rows.slice(0, 200).map((r, idx) => ({
                        line: idx + 1,
                        role_name: String((r && r.role_name) || '').trim().slice(0, 100),
                        sub_role: String((r && r.sub_role) || '').trim().slice(0, 100),
                        input_name: String((r && (r.member_name || r.input_name || r.name)) || '').trim().slice(0, 120)
                    }));
                } else if (typeof body.csvText === 'string') {
                    const records = parseCsvText(body.csvText);
                    if (records.length === 0) {
                        return res.status(400).json({
                            success: false,
                            error: 'CSV input is empty. Provide rows with role_name,sub_role,member_name.'
                        });
                    }

                    let startIndex = 0;
                    let colRole = 0;
                    let colSubRole = 1;
                    let colMember = 2;

                    const firstNorm = records[0].map(c => normalizeName(c).replace(/[\s_-]+/g, ''));
                    const looksLikeHeader = firstNorm.some(h =>
                        ['rolename', 'role', 'membername', 'member', 'subrole', 'name', 'youthname'].includes(h)
                    );
                    if (looksLikeHeader) {
                        startIndex = 1;
                        const foundRole = firstNorm.findIndex(h => ['rolename', 'role', 'primaryrole'].includes(h));
                        const foundSub = firstNorm.findIndex(h => ['subrole', 'team', 'ministry', 'details'].includes(h));
                        const foundMember = firstNorm.findIndex(h => ['membername', 'member', 'name', 'youthname', 'assignee'].includes(h));
                        if (foundRole >= 0) colRole = foundRole;
                        if (foundSub >= 0) colSubRole = foundSub;
                        else if (records[0].length === 2) colSubRole = -1;
                        if (foundMember >= 0) colMember = foundMember;
                        else if (records[0].length === 2) colMember = 1;
                    }

                    for (let i = startIndex; i < records.length && parsedItems.length < 200; i += 1) {
                        const row = records[i];
                        const roleVal = colRole >= 0 && row[colRole] != null ? String(row[colRole]).trim().slice(0, 100) : '';
                        const subVal = colSubRole >= 0 && row[colSubRole] != null ? String(row[colSubRole]).trim().slice(0, 100) : '';
                        const memberVal = colMember >= 0 && row[colMember] != null ? String(row[colMember]).trim().slice(0, 120) : '';
                        if (!roleVal && !subVal && !memberVal) continue;
                        parsedItems.push({
                            line: i + 1,
                            role_name: roleVal,
                            sub_role: subVal,
                            input_name: memberVal
                        });
                    }
                } else {
                    return res.status(400).json({
                        success: false,
                        error: 'Provide csvText or rows array for import preview.'
                    });
                }

                const [youthRows, existingTargetRoles, targetBlockouts] = await Promise.all([
                    dbAll(db, `SELECT id, name FROM youth ORDER BY name ASC`),
                    dbAll(db, `SELECT youth_id, role_name FROM event_roles WHERE event_id = ?`, [targetEventId]),
                    targetEvent.event_date
                        ? dbAll(db, `SELECT youth_id, reason FROM blockout_dates WHERE block_date = ?`, [targetEvent.event_date])
                        : Promise.resolve([])
                ]);

                const youthIndexed = youthRows.map(y => ({
                    id: parsePositiveInt(y.id),
                    name: y.name || '',
                    normName: normalizeName(y.name)
                })).filter(y => y.id);

                const existingKeys = new Set(
                    existingTargetRoles.map(r => `${r.youth_id}::${normalizeName(r.role_name)}`)
                );
                const seenBatchKeys = new Set();
                const blockoutByYouth = new Map(
                    targetBlockouts.map(b => [parsePositiveInt(b.youth_id), b.reason || 'Blocked out on this event date'])
                );

                const summary = {
                    total: parsedItems.length,
                    matched: 0,
                    ambiguous: 0,
                    unmatched: 0,
                    duplicate: 0,
                    blocked: 0
                };

                const previewRows = parsedItems.map(item => {
                    if (!item.role_name) {
                        summary.unmatched += 1;
                        return {
                            line: item.line,
                            role_name: '',
                            sub_role: item.sub_role,
                            input_name: item.input_name,
                            status: 'unmatched',
                            matched_youth_id: null,
                            matched_name: null,
                            suggestions: [],
                            blockout_reason: null,
                            error: 'Missing role_name'
                        };
                    }

                    const matchResult = findYouthMatches(item.input_name, youthIndexed);
                    if (matchResult.matchType === 'exact' || matchResult.matchType === 'fuzzy_unique') {
                        const matched = matchResult.matches[0];
                        const dupKey = `${matched.id}::${normalizeName(item.role_name)}`;

                        if (blockoutByYouth.has(matched.id)) {
                            summary.blocked += 1;
                            return {
                                line: item.line,
                                role_name: item.role_name,
                                sub_role: item.sub_role,
                                input_name: item.input_name,
                                status: 'blocked',
                                matched_youth_id: matched.id,
                                matched_name: matched.name,
                                suggestions: [],
                                blockout_reason: blockoutByYouth.get(matched.id)
                            };
                        }

                        if (existingKeys.has(dupKey) || seenBatchKeys.has(dupKey)) {
                            summary.duplicate += 1;
                            return {
                                line: item.line,
                                role_name: item.role_name,
                                sub_role: item.sub_role,
                                input_name: item.input_name,
                                status: 'duplicate',
                                matched_youth_id: matched.id,
                                matched_name: matched.name,
                                suggestions: [],
                                blockout_reason: null
                            };
                        }

                        seenBatchKeys.add(dupKey);
                        summary.matched += 1;
                        return {
                            line: item.line,
                            role_name: item.role_name,
                            sub_role: item.sub_role,
                            input_name: item.input_name,
                            status: 'matched',
                            matched_youth_id: matched.id,
                            matched_name: matched.name,
                            suggestions: matchResult.suggestions,
                            blockout_reason: null
                        };
                    }

                    if (matchResult.matchType === 'ambiguous') {
                        summary.ambiguous += 1;
                        return {
                            line: item.line,
                            role_name: item.role_name,
                            sub_role: item.sub_role,
                            input_name: item.input_name,
                            status: 'ambiguous',
                            matched_youth_id: null,
                            matched_name: null,
                            suggestions: matchResult.suggestions,
                            blockout_reason: null
                        };
                    }

                    summary.unmatched += 1;
                    return {
                        line: item.line,
                        role_name: item.role_name,
                        sub_role: item.sub_role,
                        input_name: item.input_name,
                        status: 'unmatched',
                        matched_youth_id: null,
                        matched_name: null,
                        suggestions: matchResult.suggestions,
                        blockout_reason: null
                    };
                });

                return res.json({
                    success: true,
                    event: targetEvent,
                    rows: previewRows,
                    summary
                });
            } catch (error) {
                console.error('[EventRolesBulk] POST /api/events/:id/roles/import-preview error:', error);
                return res.status(500).json({ success: false, error: 'Unable to preview CSV import.' });
            }
        }
    );

    // 7. POST /api/events/:id/roles/bulk-assign
    app.post(
        '/api/events/:id/roles/bulk-assign',
        (req, res, next) => authorizeRequest(req, res, next, canManageEventRoles),
        async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            try {
                const targetEventId = parsePositiveInt(req.params.id);
                if (!targetEventId) {
                    return res.status(400).json({ success: false, error: 'Invalid event ID.' });
                }

                const targetEvent = await dbGet(
                    db,
                    `SELECT id, name, event_date FROM events WHERE id = ?`,
                    [targetEventId]
                );
                if (!targetEvent) {
                    return res.status(404).json({ success: false, error: 'Event not found.' });
                }

                const body = req.body && typeof req.body === 'object' ? req.body : {};
                const rawAssignments = body.assignments;
                const skipBlocked = body.skip_blocked !== false;

                if (!Array.isArray(rawAssignments) || rawAssignments.length === 0) {
                    return res.status(400).json({
                        success: false,
                        error: 'assignments must be a non-empty array.'
                    });
                }
                if (rawAssignments.length > 200) {
                    return res.status(400).json({
                        success: false,
                        error: 'Cannot bulk-assign more than 200 roles at once.'
                    });
                }

                const normalized = [];
                const neededYouthIds = new Set();
                for (let i = 0; i < rawAssignments.length; i += 1) {
                    const item = rawAssignments[i];
                    if (!item || typeof item !== 'object') {
                        return res.status(400).json({ success: false, error: `Assignment #${i + 1} is invalid.` });
                    }
                    const yid = parsePositiveInt(item.youth_id);
                    const roleName = typeof item.role_name === 'string' ? item.role_name.trim().slice(0, 100) : '';
                    const subRole = typeof item.sub_role === 'string' ? item.sub_role.trim().slice(0, 100) : '';
                    if (!yid || !roleName) {
                        return res.status(400).json({
                            success: false,
                            error: `Assignment #${i + 1} requires a valid youth_id and role_name.`
                        });
                    }
                    neededYouthIds.add(yid);
                    normalized.push({ youth_id: yid, role_name: roleName, sub_role: subRole });
                }

                // Verify all referenced youth IDs exist
                const idArr = Array.from(neededYouthIds);
                const youthPlaceholders = idArr.map(() => '?').join(', ');
                const existingYouthRows = await dbAll(
                    db,
                    `SELECT id, name FROM youth WHERE id IN (${youthPlaceholders})`,
                    idArr
                );
                const youthNameById = new Map(existingYouthRows.map(y => [parsePositiveInt(y.id), y.name]));
                const missingYouthId = idArr.find(id => !youthNameById.has(id));
                if (missingYouthId) {
                    return res.status(404).json({
                        success: false,
                        error: `Member #${missingYouthId} was not found.`
                    });
                }

                const nowStr = manilaTimestampFn();

                const txResult = await withImmediateTransaction(async () => {
                    const existingTargetRoles = await dbAll(
                        db,
                        `SELECT youth_id, role_name FROM event_roles WHERE event_id = ?`,
                        [targetEventId]
                    );
                    const targetBlockouts = targetEvent.event_date
                        ? await dbAll(
                            db,
                            `SELECT youth_id, reason FROM blockout_dates WHERE block_date = ?`,
                            [targetEvent.event_date]
                        )
                        : [];

                    const existingKeys = new Set(
                        existingTargetRoles.map(r => `${r.youth_id}::${normalizeName(r.role_name)}`)
                    );
                    const blockoutByYouth = new Map(
                        targetBlockouts.map(b => [parsePositiveInt(b.youth_id), b.reason || 'Blocked out on this date'])
                    );

                    let added = 0;
                    let skippedDuplicates = 0;
                    let skippedBlocked = 0;
                    const blockedDetails = [];
                    const insertedItems = [];

                    for (const item of normalized) {
                        const key = `${item.youth_id}::${normalizeName(item.role_name)}`;
                        if (existingKeys.has(key)) {
                            skippedDuplicates += 1;
                            continue;
                        }
                        if (blockoutByYouth.has(item.youth_id)) {
                            const conflict = {
                                youth_id: item.youth_id,
                                name: youthNameById.get(item.youth_id) || `Member #${item.youth_id}`,
                                role_name: item.role_name,
                                reason: blockoutByYouth.get(item.youth_id)
                            };
                            if (!skipBlocked) {
                                const conflictErr = new Error(
                                    `${conflict.name} is blocked out on ${targetEvent.event_date}: ${conflict.reason}`
                                );
                                conflictErr.statusCode = 409;
                                conflictErr.conflict = conflict;
                                throw conflictErr;
                            }
                            skippedBlocked += 1;
                            blockedDetails.push(conflict);
                            continue;
                        }

                        const insertRes = await dbRun(
                            db,
                            `INSERT OR IGNORE INTO event_roles
                                (event_id, youth_id, role_name, sub_role, assigned_at, status)
                             VALUES (?, ?, ?, ?, ?, 'Pending')`,
                            [targetEventId, item.youth_id, item.role_name, item.sub_role, nowStr]
                        );
                        existingKeys.add(key);
                        if (insertRes && insertRes.changes > 0) {
                            added += 1;
                            insertedItems.push(item);
                        } else {
                            skippedDuplicates += 1;
                        }
                    }

                    return {
                        added,
                        skippedDuplicates,
                        skippedBlocked,
                        blockedDetails,
                        insertedItems
                    };
                });

                for (const item of txResult.insertedItems) {
                    safePushRoleNotification(item.youth_id, item.role_name, targetEvent.name);
                }

                const auditActor = getCanonicalAuditActor(req) || getCanonicalDisplayActor(req) || 'Authorized Leader';
                if (typeof logActivity === 'function') {
                    logActivity(
                        auditActor,
                        'EVENT_ROLES_BULK_ASSIGNED',
                        `Bulk-assigned ${txResult.added} roles on "${targetEvent.name}" (#${targetEventId}); duplicates=${txResult.skippedDuplicates}, blocked=${txResult.skippedBlocked}`
                    );
                }

                return res.json({
                    success: true,
                    added: txResult.added,
                    skipped_duplicates: txResult.skippedDuplicates,
                    skipped_blocked: txResult.skippedBlocked,
                    blocked_details: txResult.blockedDetails
                });
            } catch (error) {
                if (error && error.statusCode === 409) {
                    return res.status(409).json({
                        success: false,
                        error: error.message,
                        conflict: error.conflict || null
                    });
                }
                console.error('[EventRolesBulk] POST /api/events/:id/roles/bulk-assign error:', error);
                return res.status(500).json({ success: false, error: 'Unable to bulk-assign event roles.' });
            }
        }
    );
}

module.exports = {
    parseCsvText,
    normalizeTemplateRoles,
    findYouthMatches,
    neutralizeCsvCell,
    mountEventRolesBulkRoutes
};
