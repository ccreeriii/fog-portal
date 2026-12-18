'use strict';

const SITE_CATEGORIES = Object.freeze([
    'fog_center',
    'parish',
    'chapel',
    'school',
    'public_venue',
    'outreach_site',
    'other'
]);

const SITE_CATEGORIES_SET = new Set(SITE_CATEGORIES);

const SITE_CATEGORY_LABELS = Object.freeze({
    fog_center: 'FOG Center',
    parish: 'Parish',
    chapel: 'Chapel',
    school: 'School',
    public_venue: 'Public Venue',
    outreach_site: 'Outreach Site',
    other: 'Other'
});

const AFFILIATION_TYPES = Object.freeze([
    'fog_member',
    'exploring',
    'guest_other_community'
]);

const AFFILIATION_TYPES_SET = new Set(AFFILIATION_TYPES);

const AFFILIATION_LABELS = Object.freeze({
    fog_member: 'FOG Member / Regular',
    exploring: 'No Community Yet / Exploring',
    guest_other_community: 'Guest — Another Community',
    unspecified: 'Unspecified',
    '': 'Unspecified',
    null: 'Unspecified'
});

const DEFAULT_HUB_SITE = Object.freeze({
    name: 'IEC Convention Center',
    category: 'fog_center',
    area: 'Cebu City',
    address: '',
    is_default_hub: 1,
    is_active: 1,
    sort_order: 1
});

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

function isPositiveInt(value) {
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0;
    }
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return /^[1-9]\d*$/.test(trimmed) && Number.isSafeInteger(Number(trimmed));
    }
    return false;
}

function sanitizeText(value, maxLen) {
    if (typeof value !== 'string') return '';
    return value.trim().slice(0, maxLen);
}

function formatAffiliationLabel(affiliationType) {
    if (affiliationType == null) return AFFILIATION_LABELS.unspecified;
    const normalized = String(affiliationType).trim();
    if (!normalized) return AFFILIATION_LABELS.unspecified;
    return AFFILIATION_LABELS[normalized] || AFFILIATION_LABELS.unspecified;
}

function neutralizeCsvValue(value) {
    if (value == null) return '';
    const str = String(value);
    if (!str) return '';
    // Neutralize leading spreadsheet formula triggers (even after leading whitespace)
    if (/^[\s\uFEFF]*[=+\-@\t\r]/.test(str)) {
        return `'${str}`;
    }
    return str;
}

function escapeCsvCell(value) {
    const safe = neutralizeCsvValue(value);
    const escaped = safe.replace(/"/g, '""');
    return `"${escaped}"`;
}

function validateSitePayload(input, options = {}) {
    const body = input && typeof input === 'object' ? input : {};
    const isUpdate = Boolean(options.isUpdate);
    const existing = options.existing || null;

    const hasName = Object.prototype.hasOwnProperty.call(body, 'name');
    const rawName = hasName
        ? sanitizeText(typeof body.name === 'string' ? body.name : '', 140)
        : (isUpdate && existing ? sanitizeText(existing.name, 140) : '');

    if (!rawName) {
        return { ok: false, error: 'Site name is required.' };
    }

    const hasCategory = Object.prototype.hasOwnProperty.call(body, 'category');
    const rawCategory = hasCategory
        ? String(body.category == null ? '' : body.category).trim().toLowerCase()
        : (isUpdate && existing ? String(existing.category || 'outreach_site') : 'outreach_site');

    if (!SITE_CATEGORIES_SET.has(rawCategory)) {
        return {
            ok: false,
            error: `Invalid site category. Allowed values: ${SITE_CATEGORIES.join(', ')}.`
        };
    }

    const hasArea = Object.prototype.hasOwnProperty.call(body, 'area');
    const area = hasArea
        ? sanitizeText(typeof body.area === 'string' ? body.area : '', 120)
        : (isUpdate && existing ? sanitizeText(existing.area || '', 120) : '');

    const hasAddress = Object.prototype.hasOwnProperty.call(body, 'address');
    const address = hasAddress
        ? sanitizeText(typeof body.address === 'string' ? body.address : '', 300)
        : (isUpdate && existing ? sanitizeText(existing.address || '', 300) : '');

    const hasSortOrder = Object.prototype.hasOwnProperty.call(body, 'sort_order')
        && body.sort_order !== ''
        && body.sort_order !== null
        && body.sort_order !== undefined;
    let sortOrder = isUpdate && existing && Number.isFinite(Number(existing.sort_order))
        ? Number(existing.sort_order)
        : 100;
    if (hasSortOrder) {
        const parsedSort = Number(body.sort_order);
        if (!Number.isInteger(parsedSort) || parsedSort < 0 || parsedSort > 99999) {
            return { ok: false, error: 'Sort order must be an integer between 0 and 99999.' };
        }
        sortOrder = parsedSort;
    }

    const hasIsActive = Object.prototype.hasOwnProperty.call(body, 'is_active');
    let isActive = isUpdate && existing ? (Number(existing.is_active) ? 1 : 0) : 1;
    if (hasIsActive) {
        if (body.is_active === 1 || body.is_active === '1' || body.is_active === true) {
            isActive = 1;
        } else if (body.is_active === 0 || body.is_active === '0' || body.is_active === false) {
            isActive = 0;
        } else {
            return { ok: false, error: 'is_active must be 0 or 1.' };
        }
    }

    const hasDefaultHub = Object.prototype.hasOwnProperty.call(body, 'is_default_hub');
    let isDefaultHub = isUpdate && existing ? (Number(existing.is_default_hub) ? 1 : 0) : 0;
    if (hasDefaultHub) {
        if (body.is_default_hub === 1 || body.is_default_hub === '1' || body.is_default_hub === true) {
            isDefaultHub = 1;
        } else if (body.is_default_hub === 0 || body.is_default_hub === '0' || body.is_default_hub === false) {
            isDefaultHub = 0;
        } else {
            return { ok: false, error: 'is_default_hub must be 0 or 1.' };
        }
    }

    return {
        ok: true,
        value: {
            name: rawName,
            category: rawCategory,
            area,
            address,
            sort_order: sortOrder,
            is_active: isActive,
            is_default_hub: isDefaultHub
        }
    };
}

function validateAffiliationPayload(input, options = {}) {
    const body = input && typeof input === 'object' ? input : {};
    const requireAffiliation = Boolean(options.requireAffiliation);

    const rawAffil = body.affiliation_type == null ? '' : String(body.affiliation_type).trim();
    let affiliationType = null;

    if (!rawAffil) {
        if (requireAffiliation) {
            return { ok: false, error: 'Please select your community status.' };
        }
        affiliationType = null;
    } else if (!AFFILIATION_TYPES_SET.has(rawAffil)) {
        return {
            ok: false,
            error: 'Invalid community status selection.'
        };
    } else {
        affiliationType = rawAffil;
    }

    let homeCommunityName = null;
    if (affiliationType === 'guest_other_community') {
        const rawComm = typeof body.home_community_name === 'string'
            ? body.home_community_name.trim()
            : '';
        if (!rawComm) {
            return {
                ok: false,
                error: 'Please enter your home community or organization name.'
            };
        }
        if (rawComm.length > 160) {
            return {
                ok: false,
                error: 'Home community name must be 160 characters or fewer.'
            };
        }
        homeCommunityName = rawComm;
    } else {
        homeCommunityName = null;
    }

    const rawSiteId = body.home_site_id;
    const rawSiteOther = typeof body.home_site_other === 'string'
        ? body.home_site_other.trim()
        : '';

    let homeSiteId = null;
    let homeSiteOther = null;

    if (
        rawSiteId === null ||
        rawSiteId === undefined ||
        rawSiteId === '' ||
        rawSiteId === 'unspecified'
    ) {
        homeSiteId = null;
        if (rawSiteOther) {
            if (rawSiteOther.length > 160) {
                return {
                    ok: false,
                    error: 'Custom home location must be 160 characters or fewer.'
                };
            }
            homeSiteOther = rawSiteOther;
        }
    } else if (String(rawSiteId).trim().toLowerCase() === 'other' || String(rawSiteId).trim() === '__other__') {
        homeSiteId = null;
        if (rawSiteOther.length > 160) {
            return {
                ok: false,
                error: 'Custom home location must be 160 characters or fewer.'
            };
        }
        homeSiteOther = rawSiteOther || null;
    } else if (isPositiveInt(rawSiteId)) {
        homeSiteId = Number(rawSiteId);
        homeSiteOther = null;
    } else {
        return { ok: false, error: 'Invalid home site selection.' };
    }

    return {
        ok: true,
        value: {
            affiliation_type: affiliationType,
            home_community_name: homeCommunityName,
            home_site_id: homeSiteId,
            home_site_other: homeSiteOther
        }
    };
}

async function validateHomeSiteExists(db, homeSiteId) {
    if (homeSiteId == null) return null;
    if (!isPositiveInt(homeSiteId)) return null;
    return dbGet(
        db,
        `SELECT id, name, category, area, is_active FROM sites WHERE id = ?`,
        [Number(homeSiteId)]
    );
}

async function resolveSiteAndVenue(db, input = {}) {
    const payload = input && typeof input === 'object' ? input : {};
    const rawSiteId = payload.site_id;
    const rawSiteOther = typeof payload.site_other === 'string'
        ? payload.site_other.trim().slice(0, 200)
        : '';
    const rawVenue = typeof payload.venue === 'string'
        ? payload.venue.trim().slice(0, 200)
        : '';

    const rawSiteIdStr = rawSiteId == null ? '' : String(rawSiteId).trim();

    if (rawSiteIdStr && (rawSiteIdStr.toLowerCase() === 'other' || rawSiteIdStr === '__other__')) {
        const customVenue = rawSiteOther || rawVenue;
        return {
            ok: true,
            site_id: null,
            site_other: customVenue || null,
            venue: customVenue,
            site: null
        };
    }

    if (rawSiteIdStr) {
        if (!isPositiveInt(rawSiteIdStr)) {
            return { ok: false, error: 'Invalid site selection.' };
        }
        const siteId = Number(rawSiteIdStr);
        const site = await dbGet(
            db,
            `SELECT id, name, category, area, address, is_default_hub, is_active
             FROM sites
             WHERE id = ?`,
            [siteId]
        );
        if (!site) {
            return { ok: false, error: 'Selected site was not found.' };
        }
        return {
            ok: true,
            site_id: Number(site.id),
            site_other: null,
            venue: site.name,
            site
        };
    }

    if (rawSiteOther) {
        return {
            ok: true,
            site_id: null,
            site_other: rawSiteOther,
            venue: rawSiteOther,
            site: null
        };
    }

    return {
        ok: true,
        site_id: null,
        site_other: null,
        venue: rawVenue,
        site: null
    };
}

async function tableExists(db, tableName) {
    const row = await dbGet(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
        [tableName]
    );
    return Boolean(row);
}

async function addColumnIfMissing(db, tableName, columnName, columnDef) {
    const exists = await tableExists(db, tableName);
    if (!exists) return false;

    const cols = await dbAll(db, `PRAGMA table_info(${tableName})`);
    const hasColumn = cols.some(col => String(col && col.name || '').toLowerCase() === columnName.toLowerCase());
    if (hasColumn) return false;

    await dbRun(db, `ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDef}`);
    return true;
}

async function ensureSitesSchema(db, options = {}) {
    const getManilaTime = typeof options.getManilaTime === 'function'
        ? options.getManilaTime
        : () => new Date().toISOString();
    const now = getManilaTime();

    // 1. Canonical sites registry table
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS sites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            category TEXT NOT NULL DEFAULT 'outreach_site',
            area TEXT NOT NULL DEFAULT '',
            address TEXT NOT NULL DEFAULT '',
            is_default_hub INTEGER NOT NULL DEFAULT 0,
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 100,
            created_by TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )`
    );

    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_sites_active_sort
         ON sites (is_active, is_default_hub DESC, sort_order ASC)`
    );

    // 2. Idempotent seed of default hub (IEC Convention Center)
    let defaultHub = await dbGet(
        db,
        `SELECT id, name FROM sites WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1`,
        [DEFAULT_HUB_SITE.name]
    );

    if (!defaultHub) {
        const inserted = await dbRun(
            db,
            `INSERT INTO sites
                (name, category, area, address, is_default_hub, is_active, sort_order, created_by, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                DEFAULT_HUB_SITE.name,
                DEFAULT_HUB_SITE.category,
                DEFAULT_HUB_SITE.area,
                DEFAULT_HUB_SITE.address,
                DEFAULT_HUB_SITE.is_default_hub,
                DEFAULT_HUB_SITE.is_active,
                DEFAULT_HUB_SITE.sort_order,
                'system',
                now,
                now
            ]
        );
        defaultHub = { id: inserted.lastID, name: DEFAULT_HUB_SITE.name };
    }

    // 3. Additive nullable columns on events + non-destructive IEC link
    await addColumnIfMissing(db, 'events', 'site_id', 'INTEGER REFERENCES sites(id) ON DELETE SET NULL');
    await addColumnIfMissing(db, 'events', 'site_other', 'TEXT');
    if (await tableExists(db, 'events')) {
        await dbRun(
            db,
            `CREATE INDEX IF NOT EXISTS idx_events_site_id ON events (site_id)`
        );
        if (defaultHub && defaultHub.id) {
            await dbRun(
                db,
                `UPDATE events
                 SET site_id = ?
                 WHERE site_id IS NULL
                   AND LOWER(TRIM(COALESCE(venue, ''))) = 'iec convention center'`,
                [Number(defaultHub.id)]
            );
        }
    }

    // 4. Additive nullable columns on event_templates
    await addColumnIfMissing(db, 'event_templates', 'default_site_id', 'INTEGER REFERENCES sites(id) ON DELETE SET NULL');
    await addColumnIfMissing(db, 'event_templates', 'default_site_other', 'TEXT');

    // 5. Additive nullable columns on youth (never auto-guess existing rows)
    await addColumnIfMissing(db, 'youth', 'affiliation_type', 'TEXT');
    await addColumnIfMissing(db, 'youth', 'home_community_name', 'TEXT');
    await addColumnIfMissing(db, 'youth', 'home_site_id', 'INTEGER REFERENCES sites(id) ON DELETE SET NULL');
    await addColumnIfMissing(db, 'youth', 'home_site_other', 'TEXT');
    if (await tableExists(db, 'youth')) {
        await dbRun(db, `CREATE INDEX IF NOT EXISTS idx_youth_affiliation_type ON youth (affiliation_type)`);
        await dbRun(db, `CREATE INDEX IF NOT EXISTS idx_youth_home_site_id ON youth (home_site_id)`);
    }

    // 6. Additive nullable snapshot columns on pre_registrations
    await addColumnIfMissing(db, 'pre_registrations', 'affiliation_at_registration', 'TEXT');
    await addColumnIfMissing(db, 'pre_registrations', 'home_community_at_registration', 'TEXT');
    await addColumnIfMissing(db, 'pre_registrations', 'home_site_id_at_registration', 'INTEGER REFERENCES sites(id) ON DELETE SET NULL');
    await addColumnIfMissing(db, 'pre_registrations', 'home_site_other_at_registration', 'TEXT');

    return { defaultHubId: defaultHub ? Number(defaultHub.id) : null };
}

module.exports = {
    SITE_CATEGORIES,
    SITE_CATEGORY_LABELS,
    AFFILIATION_TYPES,
    AFFILIATION_LABELS,
    DEFAULT_HUB_SITE,
    isPositiveInt,
    formatAffiliationLabel,
    neutralizeCsvValue,
    escapeCsvCell,
    validateSitePayload,
    validateAffiliationPayload,
    validateHomeSiteExists,
    resolveSiteAndVenue,
    ensureSitesSchema
};
