'use strict';

const DEFAULT_AI_SETTINGS = Object.freeze({
    id: 1,
    enabled: 1,
    monthly_budget_usd: 10.0,
    soft_cap_usd: 8.5
});

function runStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function (error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function getStatement(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => {
            if (error) return reject(error);
            return resolve(row || null);
        });
    });
}

const SILAS_SCHEMA_STATEMENTS = Object.freeze([
    `CREATE TABLE IF NOT EXISTS ai_usage_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        username TEXT,
        model TEXT NOT NULL,
        mode TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        output_tokens INTEGER NOT NULL DEFAULT 0,
        estimated_cost_usd REAL NOT NULL DEFAULT 0,
        tools_called_json TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'ok',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`,
    `CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at
     ON ai_usage_logs (created_at)`,
    `CREATE TABLE IF NOT EXISTS ai_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        enabled INTEGER NOT NULL DEFAULT 1,
        monthly_budget_usd REAL NOT NULL DEFAULT 10.0,
        soft_cap_usd REAL NOT NULL DEFAULT 8.5,
        updated_by TEXT,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`
]);

/**
 * Strictly non-destructive schema initialization for Silas AI v2 usage ledger
 * and monthly budget settings.
 */
async function initSilasAiSchema(db) {
    if (!db || typeof db.run !== 'function') {
        throw new TypeError('A SQLite database instance is required for initSilasAiSchema');
    }

    for (const sql of SILAS_SCHEMA_STATEMENTS) {
        await runStatement(db, sql);
    }

    await runStatement(
        db,
        `INSERT OR IGNORE INTO ai_settings (
            id,
            enabled,
            monthly_budget_usd,
            soft_cap_usd,
            updated_by,
            updated_at
        ) VALUES (1, ?, ?, ?, 'system-seed', datetime('now'))`,
        [
            DEFAULT_AI_SETTINGS.enabled,
            DEFAULT_AI_SETTINGS.monthly_budget_usd,
            DEFAULT_AI_SETTINGS.soft_cap_usd
        ]
    );

    const settings = await getStatement(
        db,
        `SELECT id, enabled, monthly_budget_usd, soft_cap_usd, updated_by, updated_at
         FROM ai_settings
         WHERE id = 1`
    );

    return settings || { ...DEFAULT_AI_SETTINGS };
}

module.exports = {
    DEFAULT_AI_SETTINGS,
    SILAS_SCHEMA_STATEMENTS,
    initSilasAiSchema
};
