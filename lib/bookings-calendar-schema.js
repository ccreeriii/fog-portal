'use strict';

function allStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => {
            if (error) return reject(error);
            return resolve(rows || []);
        });
    });
}

function runStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

const DEFAULT_FACILITY_SPACE = Object.freeze({
    slug: 'fog-iec-center',
    name: 'FOG Ministry Center',
    location_label: 'IEC / IC3 Convention Center'
});

const DEFAULT_FACILITY_RESOURCES = Object.freeze([
    Object.freeze({ slug: 'sound-system', name: 'Sound System', category: 'audio', quantity: 1 }),
    Object.freeze({ slug: 'projector-tv', name: 'Projector / TV', category: 'visual', quantity: 1 }),
    Object.freeze({ slug: 'worship-instruments', name: 'Worship Instruments', category: 'worship', quantity: 1 }),
    Object.freeze({ slug: 'chairs-tables-setup', name: 'Chairs & Tables Setup', category: 'furniture', quantity: 1 }),
    Object.freeze({ slug: 'air-conditioning', name: 'Air Conditioning', category: 'utilities', quantity: 1 })
]);

const SCHEMA_STATEMENTS = Object.freeze([
    `CREATE TABLE IF NOT EXISTS facility_spaces (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        location_label TEXT,
        parent_space_id INTEGER,
        capacity INTEGER,
        is_active INTEGER NOT NULL DEFAULT 1
            CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (parent_space_id)
            REFERENCES facility_spaces(id)
            ON DELETE SET NULL
    )`,
    `CREATE TABLE IF NOT EXISTS facility_resources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT,
        quantity INTEGER NOT NULL DEFAULT 1
            CHECK (quantity >= 1),
        is_active INTEGER NOT NULL DEFAULT 1
            CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS facility_bookings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        space_id INTEGER NOT NULL,
        event_id INTEGER,
        ministry_id INTEGER,
        ministry_label TEXT,
        series_id TEXT,
        title TEXT NOT NULL,
        purpose TEXT,
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        setup_minutes INTEGER NOT NULL DEFAULT 0
            CHECK (setup_minutes >= 0),
        teardown_minutes INTEGER NOT NULL DEFAULT 0
            CHECK (teardown_minutes >= 0),
        expected_attendees INTEGER NOT NULL DEFAULT 0
            CHECK (expected_attendees >= 0),
        pic_youth_id INTEGER,
        pic_name TEXT,
        requested_by_user_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
        visibility TEXT NOT NULL DEFAULT 'community'
            CHECK (visibility IN ('community', 'internal')),
        create_linked_event INTEGER NOT NULL DEFAULT 1
            CHECK (create_linked_event IN (0, 1)),
        house_rules_accepted INTEGER NOT NULL DEFAULT 0
            CHECK (house_rules_accepted IN (0, 1)),
        reviewed_by_user_id INTEGER,
        reviewed_at TEXT,
        review_notes TEXT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (space_id)
            REFERENCES facility_spaces(id),
        FOREIGN KEY (event_id)
            REFERENCES events(id)
            ON DELETE SET NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_facility_bookings_schedule
     ON facility_bookings (space_id, status, start_at, end_at)`,
    `CREATE INDEX IF NOT EXISTS idx_facility_bookings_requester
     ON facility_bookings (requested_by_user_id, start_at)`,
    `CREATE INDEX IF NOT EXISTS idx_facility_bookings_series
     ON facility_bookings (series_id)`,
    `CREATE INDEX IF NOT EXISTS idx_facility_bookings_event
     ON facility_bookings (event_id)`,
    `CREATE TABLE IF NOT EXISTS facility_booking_resources (
        booking_id INTEGER NOT NULL,
        resource_id INTEGER NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1
            CHECK (quantity >= 1),
        PRIMARY KEY (booking_id, resource_id),
        FOREIGN KEY (booking_id)
            REFERENCES facility_bookings(id)
            ON DELETE CASCADE,
        FOREIGN KEY (resource_id)
            REFERENCES facility_resources(id)
            ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS facility_blackouts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        space_id INTEGER,
        title TEXT NOT NULL,
        reason TEXT,
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        created_by_user_id INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (space_id)
            REFERENCES facility_spaces(id)
            ON DELETE CASCADE
    )`,
    `CREATE INDEX IF NOT EXISTS idx_facility_blackouts_schedule
     ON facility_blackouts (space_id, start_at, end_at)`,
    `CREATE TABLE IF NOT EXISTS calendar_milestones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL
            CHECK (category IN ('liturgical', 'community', 'prayer', 'alpha')),
        start_date TEXT NOT NULL,
        end_date TEXT,
        notes TEXT,
        created_by_user_id INTEGER,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_calendar_milestones_dates
     ON calendar_milestones (start_date, end_date)`,
    `CREATE TABLE IF NOT EXISTS calendar_subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL UNIQUE,
        token TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        rotated_at TEXT
    )`
]);

async function initializeBookingsCalendarSchema(database) {
    if (!database) {
        throw new TypeError('A SQLite database instance is required');
    }

    for (const sql of SCHEMA_STATEMENTS) {
        await runStatement(database, sql);
    }

    // Additive column guard for existing databases created prior to Wave 2D
    const bookingColumns = await allStatement(database, 'PRAGMA table_info(facility_bookings)');
    const hasMinistryLabel = bookingColumns.some(col => col && col.name === 'ministry_label');
    if (!hasMinistryLabel) {
        await runStatement(database, 'ALTER TABLE facility_bookings ADD COLUMN ministry_label TEXT');
    }

    await runStatement(
        database,
        `INSERT OR IGNORE INTO facility_spaces (
            slug, name, location_label, parent_space_id, capacity, is_active
        ) VALUES (?, ?, ?, NULL, NULL, 1)`,
        [
            DEFAULT_FACILITY_SPACE.slug,
            DEFAULT_FACILITY_SPACE.name,
            DEFAULT_FACILITY_SPACE.location_label
        ]
    );

    for (const resource of DEFAULT_FACILITY_RESOURCES) {
        await runStatement(
            database,
            `INSERT OR IGNORE INTO facility_resources (
                slug, name, category, quantity, is_active
            ) VALUES (?, ?, ?, ?, 1)`,
            [resource.slug, resource.name, resource.category, resource.quantity]
        );
    }
}

module.exports = Object.freeze({
    DEFAULT_FACILITY_SPACE,
    DEFAULT_FACILITY_RESOURCES,
    initializeBookingsCalendarSchema
});
