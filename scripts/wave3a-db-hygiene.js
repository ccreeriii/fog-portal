#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const {
    auditOrphanRecords,
    cleanupOrphanRecords
} = require('../lib/db-hygiene');

function parseCliArgs(argv) {
    let dbPath = './fog_community.db';
    let hasDryRunFlag = false;
    let hasApplyFlag = false;
    let showHelp = false;

    for (let i = 0; i < argv.length; i += 1) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') {
            showHelp = true;
        } else if (arg === '--dry-run') {
            hasDryRunFlag = true;
        } else if (arg === '--apply') {
            hasApplyFlag = true;
        } else if (arg === '--db') {
            const next = argv[i + 1];
            if (!next || next.startsWith('--')) {
                throw new Error('Missing value for --db <path>.');
            }
            dbPath = next;
            i += 1;
        } else if (arg.startsWith('--db=')) {
            const value = arg.slice('--db='.length).trim();
            if (!value) {
                throw new Error('Missing value for --db=<path>.');
            }
            dbPath = value;
        } else {
            throw new Error(`Unknown argument: ${arg}`);
        }
    }

    if (hasDryRunFlag && hasApplyFlag) {
        throw new Error('Cannot specify both --dry-run and --apply.');
    }

    return {
        dbPath: path.resolve(process.cwd(), dbPath),
        dryRun: !hasApplyFlag,
        showHelp
    };
}

function openDatabase(filePath) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(filePath, sqlite3.OPEN_READWRITE, err => {
            if (err) return reject(err);
            resolve(db);
        });
    });
}

function closeDatabase(db) {
    return new Promise((resolve, reject) => {
        db.close(err => (err ? reject(err) : resolve()));
    });
}

function dbRun(db, sql) {
    return new Promise((resolve, reject) => {
        db.run(sql, err => (err ? reject(err) : resolve()));
    });
}

function dbAll(db, sql) {
    return new Promise((resolve, reject) => {
        db.all(sql, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

async function main() {
    let options;
    try {
        options = parseCliArgs(process.argv.slice(2));
    } catch (err) {
        console.error(JSON.stringify({ ok: false, error: err.message }, null, 2));
        process.exitCode = 1;
        return;
    }

    if (options.showHelp) {
        console.log('Usage: node scripts/wave3a-db-hygiene.js [--db <path>] [--dry-run | --apply]');
        console.log('Defaults: --db ./fog_community.db --dry-run');
        return;
    }

    if (!fs.existsSync(options.dbPath)) {
        console.error(
            JSON.stringify(
                {
                    ok: false,
                    db_path: options.dbPath,
                    error: 'SQLite database file not found.'
                },
                null,
                2
            )
        );
        process.exitCode = 1;
        return;
    }

    let db;
    try {
        db = await openDatabase(options.dbPath);
        await dbRun(db, 'PRAGMA busy_timeout = 5000;');
        await dbRun(db, 'PRAGMA foreign_keys = ON;');

        const integrityRows = await dbAll(db, 'PRAGMA integrity_check;');
        const integrityMessages = integrityRows.map(row => String(row.integrity_check || ''));
        const integrityOk =
            integrityMessages.length === 1 &&
            integrityMessages[0].toLowerCase() === 'ok';

        if (!integrityOk) {
            console.log(
                JSON.stringify(
                    {
                        ok: false,
                        mode: options.dryRun ? 'dry-run' : 'apply',
                        db_path: options.dbPath,
                        integrity_check: integrityMessages.join('; ') || 'unknown',
                        error: 'PRAGMA integrity_check did not return ok; aborted without changes.'
                    },
                    null,
                    2
                )
            );
            process.exitCode = 1;
            return;
        }

        const audit = await auditOrphanRecords(db);
        const summary = {
            ok: true,
            mode: options.dryRun ? 'dry-run' : 'apply',
            db_path: options.dbPath,
            integrity_check: 'ok',
            audit
        };

        if (!options.dryRun) {
            summary.cleanup = await cleanupOrphanRecords(db, { dryRun: false });
        }

        console.log(JSON.stringify(summary, null, 2));
        process.exitCode = 0;
    } catch (err) {
        console.error(
            JSON.stringify(
                {
                    ok: false,
                    mode: options.dryRun ? 'dry-run' : 'apply',
                    db_path: options.dbPath,
                    error: err && err.message ? err.message : String(err)
                },
                null,
                2
            )
        );
        process.exitCode = 1;
    } finally {
        if (db) {
            try {
                await closeDatabase(db);
            } catch (_closeErr) {
                // Ignore close error on exit.
            }
        }
    }
}

if (require.main === module) {
    void main();
}

module.exports = { parseCliArgs };
