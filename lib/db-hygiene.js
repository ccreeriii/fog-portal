'use strict';

const SAMPLE_ID_LIMIT = 25;
const dbTransactionQueues = new WeakMap();

const ORPHAN_TARGET_TABLES = Object.freeze([
    'attendance',
    'pre_registrations',
    'event_roles',
    'small_group_members'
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

function enqueueDbWork(db, taskFn) {
    const previous = dbTransactionQueues.get(db) || Promise.resolve();
    const next = previous.catch(() => {}).then(taskFn);
    const tail = next.catch(() => {});
    dbTransactionQueues.set(db, tail);
    return next;
}

async function runInImmediateTransaction(db, workFn) {
    return enqueueDbWork(db, async () => {
        await dbRun(db, 'BEGIN IMMEDIATE');
        try {
            const result = await workFn();
            await dbRun(db, 'COMMIT');
            return result;
        } catch (err) {
            try {
                await dbRun(db, 'ROLLBACK');
            } catch (_rollbackErr) {
                // Ignore secondary rollback failure; propagate original error.
            }
            throw err;
        }
    });
}

async function getExistingTables(db) {
    const rows = await dbAll(
        db,
        `SELECT name FROM sqlite_master WHERE type = 'table'`
    );
    return new Set(rows.map(r => r.name));
}

async function initHygieneArchiveSchema(db) {
    await dbRun(
        db,
        `CREATE TABLE IF NOT EXISTS hygiene_orphan_archive (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            source_table TEXT NOT NULL,
            source_row_id TEXT,
            row_json TEXT NOT NULL,
            reason TEXT NOT NULL,
            archived_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
    );
    await dbRun(
        db,
        `CREATE INDEX IF NOT EXISTS idx_hygiene_orphan_archive_source
         ON hygiene_orphan_archive (source_table, archived_at)`
    );
}

function buildOrphanSpecs(existingTables) {
    const specs = [];

    // 1. attendance: event_id missing from events OR youth_id missing from youth
    if (existingTables.has('attendance')) {
        const checkEvent = existingTables.has('events');
        const checkYouth = existingTables.has('youth');
        const eventMissingExpr = checkEvent
            ? `(t.event_id IS NULL OR NOT EXISTS (SELECT 1 FROM events p WHERE p.id = t.event_id))`
            : '0';
        const youthMissingExpr = checkYouth
            ? `(t.youth_id IS NULL OR NOT EXISTS (SELECT 1 FROM youth y WHERE y.id = t.youth_id))`
            : '0';
        specs.push({
            table: 'attendance',
            checkable: checkEvent || checkYouth,
            eventMissingExpr,
            youthMissingExpr,
            labelA: 'event',
            labelB: 'youth'
        });
    } else {
        specs.push({ table: 'attendance', tableMissing: true });
    }

    // 2. pre_registrations: event_id missing from events OR (youth_id IS NOT NULL and missing from youth)
    if (existingTables.has('pre_registrations')) {
        const checkEvent = existingTables.has('events');
        const checkYouth = existingTables.has('youth');
        const eventMissingExpr = checkEvent
            ? `(t.event_id IS NULL OR NOT EXISTS (SELECT 1 FROM events p WHERE p.id = t.event_id))`
            : '0';
        const youthMissingExpr = checkYouth
            ? `(t.youth_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM youth y WHERE y.id = t.youth_id))`
            : '0';
        specs.push({
            table: 'pre_registrations',
            checkable: checkEvent || checkYouth,
            eventMissingExpr,
            youthMissingExpr,
            labelA: 'event',
            labelB: 'youth'
        });
    } else {
        specs.push({ table: 'pre_registrations', tableMissing: true });
    }

    // 3. event_roles: event_id missing from events OR (youth_id IS NOT NULL and missing from youth)
    if (existingTables.has('event_roles')) {
        const checkEvent = existingTables.has('events');
        const checkYouth = existingTables.has('youth');
        const eventMissingExpr = checkEvent
            ? `(t.event_id IS NULL OR NOT EXISTS (SELECT 1 FROM events p WHERE p.id = t.event_id))`
            : '0';
        const youthMissingExpr = checkYouth
            ? `(t.youth_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM youth y WHERE y.id = t.youth_id))`
            : '0';
        specs.push({
            table: 'event_roles',
            checkable: checkEvent || checkYouth,
            eventMissingExpr,
            youthMissingExpr,
            labelA: 'event',
            labelB: 'youth'
        });
    } else {
        specs.push({ table: 'event_roles', tableMissing: true });
    }

    // 4. small_group_members: group_id missing from small_groups OR youth_id missing from youth
    if (existingTables.has('small_group_members')) {
        const checkGroup = existingTables.has('small_groups');
        const checkYouth = existingTables.has('youth');
        const groupMissingExpr = checkGroup
            ? `(t.group_id IS NULL OR NOT EXISTS (SELECT 1 FROM small_groups g WHERE g.id = t.group_id))`
            : '0';
        const youthMissingExpr = checkYouth
            ? `(t.youth_id IS NULL OR NOT EXISTS (SELECT 1 FROM youth y WHERE y.id = t.youth_id))`
            : '0';
        specs.push({
            table: 'small_group_members',
            checkable: checkGroup || checkYouth,
            eventMissingExpr: groupMissingExpr,
            youthMissingExpr,
            labelA: 'small_group',
            labelB: 'youth'
        });
    } else {
        specs.push({ table: 'small_group_members', tableMissing: true });
    }

    return specs;
}

function classifyOrphanReason(missingA, missingB, labelA, labelB) {
    if (missingA && missingB) return `missing_${labelA}_and_${labelB}`;
    if (missingA) return `missing_${labelA}`;
    return `missing_${labelB}`;
}

async function fetchOrphanRowsForSpec(db, spec) {
    if (spec.tableMissing || !spec.checkable) return [];
    const sql = `
        SELECT
            t.rowid AS __hygiene_rowid,
            CASE WHEN ${spec.eventMissingExpr} THEN 1 ELSE 0 END AS __missing_a,
            CASE WHEN ${spec.youthMissingExpr} THEN 1 ELSE 0 END AS __missing_b,
            t.*
        FROM "${spec.table}" t
        WHERE ${spec.eventMissingExpr} OR ${spec.youthMissingExpr}
        ORDER BY t.rowid ASC
    `;
    const rows = await dbAll(db, sql);
    return rows.map(row => {
        const rowid = row.__hygiene_rowid;
        const missingA = Boolean(row.__missing_a);
        const missingB = Boolean(row.__missing_b);
        const snapshot = {};
        for (const [key, value] of Object.entries(row)) {
            if (key === '__hygiene_rowid' || key === '__missing_a' || key === '__missing_b') {
                continue;
            }
            snapshot[key] = value;
        }
        const sourceRowId = snapshot.id !== undefined && snapshot.id !== null
            ? String(snapshot.id)
            : String(rowid);
        const reason = classifyOrphanReason(missingA, missingB, spec.labelA, spec.labelB);
        return {
            rowid,
            sourceRowId,
            reason,
            snapshot
        };
    });
}

async function auditOrphanRecords(db) {
    const fkRow = await dbGet(db, 'PRAGMA foreign_keys;');
    const foreignKeysEnabled = Boolean(fkRow && Number(fkRow.foreign_keys) === 1);
    const fkViolations = await dbAll(db, 'PRAGMA foreign_key_check;');
    const existingTables = await getExistingTables(db);
    const specs = buildOrphanSpecs(existingTables);

    const orphans = {};
    let totalOrphans = 0;

    for (const spec of specs) {
        if (spec.tableMissing) {
            orphans[spec.table] = {
                table_exists: false,
                count: 0,
                sample_ids: [],
                reasons: {}
            };
            continue;
        }

        const detected = await fetchOrphanRowsForSpec(db, spec);
        const reasons = {};
        for (const item of detected) {
            reasons[item.reason] = (reasons[item.reason] || 0) + 1;
        }
        totalOrphans += detected.length;
        orphans[spec.table] = {
            table_exists: true,
            count: detected.length,
            sample_ids: detected.slice(0, SAMPLE_ID_LIMIT).map(item => {
                const numeric = Number(item.sourceRowId);
                return Number.isSafeInteger(numeric) && String(numeric) === item.sourceRowId
                    ? numeric
                    : item.sourceRowId;
            }),
            reasons
        };
    }

    return {
        foreign_keys_enabled: foreignKeysEnabled,
        fk_violations: fkViolations,
        total_orphans: totalOrphans,
        orphans
    };
}

async function cleanupOrphanRecords(db, options = {}) {
    const dryRun = options && options.dryRun === false ? false : true;
    if (dryRun) {
        const audit = await auditOrphanRecords(db);
        return {
            dryRun: true,
            ...audit
        };
    }

    await initHygieneArchiveSchema(db);

    const { archivedCount, deletedByTable } = await runInImmediateTransaction(db, async () => {
        const existingTables = await getExistingTables(db);
        const specs = buildOrphanSpecs(existingTables);
        const deletedCounts = {};
        for (const table of ORPHAN_TARGET_TABLES) {
            deletedCounts[table] = 0;
        }
        let totalArchived = 0;

        for (const spec of specs) {
            if (spec.tableMissing || !spec.checkable) continue;
            const detected = await fetchOrphanRowsForSpec(db, spec);
            for (const item of detected) {
                await dbRun(
                    db,
                    `INSERT INTO hygiene_orphan_archive
                        (source_table, source_row_id, row_json, reason)
                     VALUES (?, ?, ?, ?)`,
                    [
                        spec.table,
                        item.sourceRowId,
                        JSON.stringify(item.snapshot),
                        item.reason
                    ]
                );
                const delRes = await dbRun(
                    db,
                    `DELETE FROM "${spec.table}" WHERE rowid = ?`,
                    [item.rowid]
                );
                totalArchived += 1;
                deletedCounts[spec.table] += delRes.changes;
            }
        }

        return {
            archivedCount: totalArchived,
            deletedByTable: deletedCounts
        };
    });

    const postCheckFkViolations = await dbAll(db, 'PRAGMA foreign_key_check;');
    return {
        dryRun: false,
        archivedCount,
        deletedByTable,
        postCheckFkViolations
    };
}

async function deleteIfTableExists(db, existingTables, table, sql, params) {
    if (!existingTables.has(table)) return 0;
    const res = await dbRun(db, sql, params);
    return res.changes;
}

async function safeDeleteEvent(db, eventId) {
    return runInImmediateTransaction(db, async () => {
        const tables = await getExistingTables(db);
        await deleteIfTableExists(db, tables, 'attendance', 'DELETE FROM attendance WHERE event_id = ?', [eventId]);
        await deleteIfTableExists(db, tables, 'pre_registrations', 'DELETE FROM pre_registrations WHERE event_id = ?', [eventId]);
        await deleteIfTableExists(db, tables, 'event_roles', 'DELETE FROM event_roles WHERE event_id = ?', [eventId]);
        await deleteIfTableExists(db, tables, 'growth_event_series_events', 'DELETE FROM growth_event_series_events WHERE event_id = ?', [eventId]);
        await deleteIfTableExists(db, tables, 'growth_event_task_map', 'DELETE FROM growth_event_task_map WHERE event_id = ?', [eventId]);
        const result = await dbRun(db, 'DELETE FROM events WHERE id = ?', [eventId]);
        return { deleted: result.changes };
    });
}

async function safeDeleteYouth(db, youthId) {
    return runInImmediateTransaction(db, async () => {
        const tables = await getExistingTables(db);
        const linkedUsers = tables.has('users')
            ? await dbAll(db, 'SELECT id FROM users WHERE youth_id = ?', [youthId])
            : [];
        const userIds = linkedUsers.map(u => u.id).filter(id => id !== null && id !== undefined);

        // Watchtower prayer coverage must be deleted before claims (FK claim_id -> claims.id)
        await deleteIfTableExists(
            db,
            tables,
            'watchtower_prayer_coverage',
            'DELETE FROM watchtower_prayer_coverage WHERE covered_youth_id = ? OR intercessor_youth_id = ?',
            [youthId, youthId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'watchtower_prayer_claims',
            'DELETE FROM watchtower_prayer_claims WHERE covered_youth_id = ? OR claimant_youth_id = ?',
            [youthId, youthId]
        );
        if (tables.has('prayer_covenant_daily_pals') && tables.has('growth_onboarding_enrollments')) {
            await dbRun(
                db,
                'DELETE FROM prayer_covenant_daily_pals WHERE sender_youth_id = ? OR pal_youth_id = ?',
                [youthId, youthId]
            );
        }
        await deleteIfTableExists(
            db,
            tables,
            'growth_legacy_transitions',
            'DELETE FROM growth_legacy_transitions WHERE youth_id = ?',
            [youthId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'community_spotlight_member_state',
            'DELETE FROM community_spotlight_member_state WHERE youth_id = ?',
            [youthId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_game_member_badges',
            'DELETE FROM campfire_game_member_badges WHERE youth_id = ?',
            [youthId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_completion_participants',
            'DELETE FROM campfire_challenge_carry_flame_completion_participants WHERE youth_id = ?',
            [youthId]
        );

        // Campfire challenge leaf references to youth_id / user_id
        if (userIds.length > 0) {
            const placeholders = userIds.map(() => '?').join(', ');
            const assignmentSubquery = `SELECT id FROM campfire_challenge_controller_assignments WHERE youth_id = ? OR user_id IN (${placeholders})`;
            const assignmentParams = [youthId, ...userIds];
            if (tables.has('campfire_challenge_controller_assignments')) {
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_contributions',
                    `DELETE FROM campfire_challenge_carry_flame_contributions WHERE assignment_id IN (${assignmentSubquery}) OR target_assignment_id IN (${assignmentSubquery})`,
                    [...assignmentParams, ...assignmentParams]
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_commands',
                    `DELETE FROM campfire_challenge_carry_flame_commands WHERE assignment_id IN (${assignmentSubquery})`,
                    assignmentParams
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_completion_participants',
                    `DELETE FROM campfire_challenge_carry_flame_completion_participants WHERE assignment_id IN (${assignmentSubquery})`,
                    assignmentParams
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_score_events',
                    `UPDATE campfire_challenge_score_events SET controller_assignment_id = NULL WHERE controller_assignment_id IN (${assignmentSubquery})`,
                    assignmentParams
                );
            }
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_leases',
                `DELETE FROM campfire_challenge_controller_leases WHERE youth_id = ? OR user_id IN (${placeholders})`,
                [youthId, ...userIds]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_leases',
                `UPDATE campfire_challenge_controller_leases SET released_by_user_id = NULL WHERE released_by_user_id IN (${placeholders})`,
                userIds
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_score_events',
                `UPDATE campfire_challenge_score_events SET actor_user_id = NULL WHERE actor_user_id IN (${placeholders})`,
                userIds
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_score_events',
                'UPDATE campfire_challenge_score_events SET actor_youth_id = NULL WHERE actor_youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_lobby_messages',
                `UPDATE campfire_challenge_lobby_messages SET user_id = NULL WHERE user_id IN (${placeholders})`,
                userIds
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_lobby_messages',
                `UPDATE campfire_challenge_lobby_messages SET deleted_by_user_id = NULL WHERE deleted_by_user_id IN (${placeholders})`,
                userIds
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_lobby_messages',
                'UPDATE campfire_challenge_lobby_messages SET youth_id = NULL WHERE youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_assignments',
                `DELETE FROM campfire_challenge_controller_assignments WHERE youth_id = ? OR user_id IN (${placeholders})`,
                [youthId, ...userIds]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_participants',
                `DELETE FROM campfire_challenge_participants WHERE youth_id = ? OR user_id IN (${placeholders})`,
                [youthId, ...userIds]
            );
            await deleteIfTableExists(
                db,
                tables,
                'legal_acceptances',
                `DELETE FROM legal_acceptances WHERE user_id IN (${placeholders})`,
                userIds
            );
        } else {
            if (tables.has('campfire_challenge_controller_assignments')) {
                const assignmentSubquery = 'SELECT id FROM campfire_challenge_controller_assignments WHERE youth_id = ?';
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_contributions',
                    `DELETE FROM campfire_challenge_carry_flame_contributions WHERE assignment_id IN (${assignmentSubquery}) OR target_assignment_id IN (${assignmentSubquery})`,
                    [youthId, youthId]
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_commands',
                    `DELETE FROM campfire_challenge_carry_flame_commands WHERE assignment_id IN (${assignmentSubquery})`,
                    [youthId]
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_carry_flame_completion_participants',
                    `DELETE FROM campfire_challenge_carry_flame_completion_participants WHERE assignment_id IN (${assignmentSubquery})`,
                    [youthId]
                );
                await deleteIfTableExists(
                    db,
                    tables,
                    'campfire_challenge_score_events',
                    `UPDATE campfire_challenge_score_events SET controller_assignment_id = NULL WHERE controller_assignment_id IN (${assignmentSubquery})`,
                    [youthId]
                );
            }
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_leases',
                'DELETE FROM campfire_challenge_controller_leases WHERE youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_score_events',
                'UPDATE campfire_challenge_score_events SET actor_youth_id = NULL WHERE actor_youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_lobby_messages',
                'UPDATE campfire_challenge_lobby_messages SET youth_id = NULL WHERE youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_assignments',
                'DELETE FROM campfire_challenge_controller_assignments WHERE youth_id = ?',
                [youthId]
            );
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_participants',
                'DELETE FROM campfire_challenge_participants WHERE youth_id = ?',
                [youthId]
            );
        }

        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenges',
            'UPDATE campfire_challenges SET created_by_youth_id = NULL WHERE created_by_youth_id = ?',
            [youthId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenges',
            'UPDATE campfire_challenges SET host_youth_id = NULL WHERE host_youth_id = ?',
            [youthId]
        );

        // Non-FK child tables referencing youth_id (prevent orphan creation)
        await deleteIfTableExists(db, tables, 'attendance', 'DELETE FROM attendance WHERE youth_id = ?', [youthId]);
        await deleteIfTableExists(db, tables, 'pre_registrations', 'DELETE FROM pre_registrations WHERE youth_id = ?', [youthId]);
        await deleteIfTableExists(db, tables, 'event_roles', 'DELETE FROM event_roles WHERE youth_id = ?', [youthId]);
        await deleteIfTableExists(db, tables, 'small_group_members', 'DELETE FROM small_group_members WHERE youth_id = ?', [youthId]);
        await deleteIfTableExists(db, tables, 'ministry_members', 'DELETE FROM ministry_members WHERE youth_id = ?', [youthId]);
        await deleteIfTableExists(db, tables, 'blockout_dates', 'DELETE FROM blockout_dates WHERE youth_id = ?', [youthId]);

        await deleteIfTableExists(db, tables, 'users', 'DELETE FROM users WHERE youth_id = ?', [youthId]);
        const result = await dbRun(db, 'DELETE FROM youth WHERE id = ?', [youthId]);
        return { deleted: result.changes };
    });
}

async function safeDeleteSmallGroup(db, groupId) {
    return runInImmediateTransaction(db, async () => {
        const tables = await getExistingTables(db);
        // Delete child rows before parent small_groups
        await deleteIfTableExists(db, tables, 'small_group_members', 'DELETE FROM small_group_members WHERE group_id = ?', [groupId]);
        await deleteIfTableExists(db, tables, 'group_sessions', 'DELETE FROM group_sessions WHERE group_id = ?', [groupId]);
        await deleteIfTableExists(db, tables, 'small_group_chats', 'DELETE FROM small_group_chats WHERE group_id = ?', [groupId]);
        await deleteIfTableExists(db, tables, 'group_memories', 'DELETE FROM group_memories WHERE group_id = ?', [groupId]);

        // Campfire tables referencing small_groups(id) in leaf-to-parent order
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_contributions',
            'DELETE FROM campfire_challenge_carry_flame_contributions WHERE campfire_id = ? OR target_campfire_id = ?',
            [groupId, groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_commands',
            'DELETE FROM campfire_challenge_carry_flame_commands WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_completion_participants',
            'DELETE FROM campfire_challenge_carry_flame_completion_participants WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_stage_records',
            'DELETE FROM campfire_challenge_carry_flame_stage_records WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_carry_flame_teams',
            'DELETE FROM campfire_challenge_carry_flame_teams WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_score_events',
            'DELETE FROM campfire_challenge_score_events WHERE campfire_id = ?',
            [groupId]
        );
        if (tables.has('campfire_challenge_controller_assignments')) {
            await deleteIfTableExists(
                db,
                tables,
                'campfire_challenge_controller_leases',
                'DELETE FROM campfire_challenge_controller_leases WHERE assignment_id IN (SELECT id FROM campfire_challenge_controller_assignments WHERE campfire_id = ?)',
                [groupId]
            );
        }
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_controller_assignments',
            'DELETE FROM campfire_challenge_controller_assignments WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_team_scores',
            'DELETE FROM campfire_challenge_team_scores WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_participants',
            'DELETE FROM campfire_challenge_participants WHERE campfire_id = ?',
            [groupId]
        );
        await deleteIfTableExists(
            db,
            tables,
            'campfire_challenge_teams',
            'DELETE FROM campfire_challenge_teams WHERE campfire_id = ?',
            [groupId]
        );

        const result = await dbRun(db, 'DELETE FROM small_groups WHERE id = ?', [groupId]);
        return { deleted: result.changes };
    });
}

module.exports = {
    ORPHAN_TARGET_TABLES,
    initHygieneArchiveSchema,
    auditOrphanRecords,
    cleanupOrphanRecords,
    safeDeleteEvent,
    safeDeleteYouth,
    safeDeleteSmallGroup
};
