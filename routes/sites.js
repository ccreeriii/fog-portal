'use strict';

const {
    SITE_CATEGORIES,
    SITE_CATEGORY_LABELS,
    isPositiveInt,
    validateSitePayload
} = require('../lib/sites-schema');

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

function canManageSites(auth, helpers = {}) {
    if (!auth) return false;
    const isStrongAdmin = helpers.isStrongAdmin;
    const authorizationHasPermission = helpers.authorizationHasPermission;

    if (typeof isStrongAdmin === 'function' && isStrongAdmin(auth)) {
        return true;
    }

    if (typeof authorizationHasPermission === 'function') {
        return Boolean(
            authorizationHasPermission(auth, 'access_events') &&
            authorizationHasPermission(auth, 'edit_entries')
        );
    }

    const perms = Array.isArray(auth.permissions) ? auth.permissions : [];
    return perms.includes('access_events') && perms.includes('edit_entries');
}

function serializeSiteRow(row) {
    if (!row) return null;
    const category = String(row.category || 'outreach_site');
    return {
        id: Number(row.id),
        name: String(row.name || ''),
        category,
        category_label: SITE_CATEGORY_LABELS[category] || 'Outreach Site',
        area: String(row.area || ''),
        address: String(row.address || ''),
        is_default_hub: Boolean(Number(row.is_default_hub)),
        is_active: Boolean(Number(row.is_active)),
        sort_order: Number(row.sort_order == null ? 100 : row.sort_order),
        created_at: row.created_at || '',
        updated_at: row.updated_at || ''
    };
}

function mountSitesRoutes(app, deps) {
    const {
        db,
        authorizeRequest,
        loadOptionalAuthorizationContext,
        authorizationHasPermission,
        isStrongAdmin,
        getCanonicalAuditActor,
        getManilaTime,
        logActivity
    } = deps;

    const authHelpers = { isStrongAdmin, authorizationHasPermission };

    const requireSiteManager = (req, res, next) =>
        authorizeRequest(req, res, next, auth => canManageSites(auth, authHelpers));

    const resolveActor = (req) => {
        if (typeof getCanonicalAuditActor === 'function') {
            return getCanonicalAuditActor(req) || (req.auth && req.auth.username) || 'leader';
        }
        return (req.auth && req.auth.username) || 'leader';
    };

    const resolveNow = () => (typeof getManilaTime === 'function' ? getManilaTime() : new Date().toISOString());

    // ------------------------------------------------------------------
    // GET /api/sites — Public non-PII active list; include_inactive=1
    //                  honored ONLY for authorized Site Managers.
    // ------------------------------------------------------------------
    app.get('/api/sites', async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const rawInclude = String(req.query && req.query.include_inactive || '').trim().toLowerCase();
            const wantsInactive = rawInclude === '1' || rawInclude === 'true';

            let includeInactive = false;
            if (wantsInactive && typeof loadOptionalAuthorizationContext === 'function') {
                const auth = await loadOptionalAuthorizationContext(req);
                if (canManageSites(auth, authHelpers)) {
                    includeInactive = true;
                }
            }

            const sql = `
                SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                FROM sites
                ${includeInactive ? '' : 'WHERE is_active = 1'}
                ORDER BY is_default_hub DESC, sort_order ASC, LOWER(name) ASC, id ASC
            `;
            const rows = await dbAll(db, sql);
            return res.status(200).json({
                sites: rows.map(serializeSiteRow),
                categories: SITE_CATEGORIES,
                category_labels: SITE_CATEGORY_LABELS
            });
        } catch (err) {
            console.error('[Sites] GET /api/sites error:', err);
            return res.status(500).json({ error: 'Unable to load sites.' });
        }
    });

    // ------------------------------------------------------------------
    // POST /api/sites — Create predetermined outreach/ministry site
    // ------------------------------------------------------------------
    app.post('/api/sites', requireSiteManager, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        try {
            const validation = validateSitePayload(req.body || {}, { isUpdate: false });
            if (!validation.ok) {
                return res.status(400).json({ error: validation.error });
            }

            const data = validation.value;
            const duplicate = await dbGet(
                db,
                `SELECT id FROM sites WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1`,
                [data.name]
            );
            if (duplicate) {
                return res.status(409).json({ error: 'A site with that name already exists.' });
            }

            const actor = resolveActor(req);
            const now = resolveNow();

            const insertRes = await dbRun(
                db,
                `INSERT INTO sites
                    (name, category, area, address, is_default_hub, is_active, sort_order, created_by, created_at, updated_at)
                 VALUES (?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`,
                [
                    data.name,
                    data.category,
                    data.area,
                    data.address,
                    data.sort_order,
                    actor,
                    now,
                    now
                ]
            );

            const created = await dbGet(
                db,
                `SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                 FROM sites WHERE id = ?`,
                [insertRes.lastID]
            );

            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'SITE_CREATED',
                    `Created site "${data.name}" (#${insertRes.lastID}, category=${data.category}, area=${data.area || 'n/a'})`
                );
            }

            return res.status(201).json({ site: serializeSiteRow(created) });
        } catch (err) {
            if (err && /UNIQUE constraint failed/i.test(String(err.message || ''))) {
                return res.status(409).json({ error: 'A site with that name already exists.' });
            }
            console.error('[Sites] POST /api/sites error:', err);
            return res.status(500).json({ error: 'Unable to create site.' });
        }
    });

    // ------------------------------------------------------------------
    // PUT /api/sites/:id — Update site details
    // ------------------------------------------------------------------
    app.put('/api/sites/:id', requireSiteManager, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).json({ error: 'Site not found.' });
        }
        const siteId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                 FROM sites WHERE id = ?`,
                [siteId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Site not found.' });
            }

            const validation = validateSitePayload(req.body || {}, { isUpdate: true, existing });
            if (!validation.ok) {
                return res.status(400).json({ error: validation.error });
            }

            const data = validation.value;

            if (data.is_active === 0 && Number(existing.is_default_hub) === 1 && data.is_default_hub === 1) {
                return res.status(400).json({
                    error: 'Cannot deactivate the default hub site unless default hub status is cleared.'
                });
            }

            const duplicate = await dbGet(
                db,
                `SELECT id FROM sites WHERE LOWER(TRIM(name)) = LOWER(?) AND id != ? LIMIT 1`,
                [data.name, siteId]
            );
            if (duplicate) {
                return res.status(409).json({ error: 'A site with that name already exists.' });
            }

            const actor = resolveActor(req);
            const now = resolveNow();

            await dbRun(
                db,
                `UPDATE sites
                 SET name = ?, category = ?, area = ?, address = ?, sort_order = ?, is_active = ?, is_default_hub = ?, updated_at = ?
                 WHERE id = ?`,
                [
                    data.name,
                    data.category,
                    data.area,
                    data.address,
                    data.sort_order,
                    data.is_active,
                    data.is_default_hub,
                    now,
                    siteId
                ]
            );

            const updated = await dbGet(
                db,
                `SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                 FROM sites WHERE id = ?`,
                [siteId]
            );

            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'SITE_UPDATED',
                    `Updated site "${data.name}" (#${siteId})`
                );
            }

            return res.status(200).json({ site: serializeSiteRow(updated) });
        } catch (err) {
            if (err && /UNIQUE constraint failed/i.test(String(err.message || ''))) {
                return res.status(409).json({ error: 'A site with that name already exists.' });
            }
            console.error('[Sites] PUT /api/sites/:id error:', err);
            return res.status(500).json({ error: 'Unable to update site.' });
        }
    });

    // ------------------------------------------------------------------
    // PATCH /api/sites/:id/status — Soft-deactivate or reactivate site
    // ------------------------------------------------------------------
    app.patch('/api/sites/:id/status', requireSiteManager, async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!isPositiveInt(req.params.id)) {
            return res.status(404).json({ error: 'Site not found.' });
        }
        const siteId = Number(req.params.id);

        try {
            const existing = await dbGet(
                db,
                `SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                 FROM sites WHERE id = ?`,
                [siteId]
            );
            if (!existing) {
                return res.status(404).json({ error: 'Site not found.' });
            }

            const body = req.body && typeof req.body === 'object' ? req.body : {};
            const rawActive = body.is_active;
            let nextActive = null;
            if (rawActive === 1 || rawActive === '1' || rawActive === true) nextActive = 1;
            else if (rawActive === 0 || rawActive === '0' || rawActive === false) nextActive = 0;

            if (nextActive === null) {
                return res.status(400).json({ error: 'is_active must be 0 or 1.' });
            }

            const clearDefaultHub = Boolean(body.clear_default_hub === true || body.clear_default_hub === 1 || body.is_default_hub === 0 || body.is_default_hub === false);
            if (nextActive === 0 && Number(existing.is_default_hub) === 1 && !clearDefaultHub) {
                return res.status(400).json({
                    error: 'Cannot deactivate the default hub site.'
                });
            }

            const nextDefaultHub = nextActive === 0 && clearDefaultHub ? 0 : Number(existing.is_default_hub);
            const actor = resolveActor(req);
            const now = resolveNow();

            await dbRun(
                db,
                `UPDATE sites
                 SET is_active = ?, is_default_hub = ?, updated_at = ?
                 WHERE id = ?`,
                [nextActive, nextDefaultHub, now, siteId]
            );

            const updated = await dbGet(
                db,
                `SELECT id, name, category, area, address, is_default_hub, is_active, sort_order, created_at, updated_at
                 FROM sites WHERE id = ?`,
                [siteId]
            );

            if (typeof logActivity === 'function') {
                logActivity(
                    actor,
                    'SITE_STATUS_UPDATED',
                    `${nextActive ? 'Reactivated' : 'Deactivated'} site "${existing.name}" (#${siteId})`
                );
            }

            return res.status(200).json({ site: serializeSiteRow(updated) });
        } catch (err) {
            console.error('[Sites] PATCH /api/sites/:id/status error:', err);
            return res.status(500).json({ error: 'Unable to update site status.' });
        }
    });
}

module.exports = {
    canManageSites,
    serializeSiteRow,
    mountSitesRoutes
};
