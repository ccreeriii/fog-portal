'use strict';

const CarryTheFlame = require('./carry-the-flame');
const Physics = require('./carry-the-flame-physics');

const PHASE_PREPARED = 'prepared';
const PHASE_ACTIVE = 'active';
const PHASE_RESOLVED = 'resolved';
const PHASE_COMPLETE = 'mission-complete';
const CHECKPOINT_PERSIST_MS = 1000;

class CarryTheFlameLiveError extends Error {
    constructor(message, code = 'CARRY_THE_FLAME_ERROR', statusCode = 400) {
        super(message);
        this.name = 'CarryTheFlameLiveError';
        this.code = code;
        this.statusCode = statusCode;
    }
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => database.run(sql, params, function callback(error) {
        if (error) reject(error);
        else resolve({ lastID: this.lastID, changes: this.changes });
    }));
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => database.get(sql, params, (error, row) => error ? reject(error) : resolve(row || null)));
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => database.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows || [])));
}

function exec(database, sql) {
    return new Promise((resolve, reject) => database.exec(sql, error => error ? reject(error) : resolve()));
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_rounds (
    round_id INTEGER PRIMARY KEY,
    stage_number INTEGER NOT NULL DEFAULT 1 CHECK (stage_number BETWEEN 1 AND 10),
    phase TEXT NOT NULL DEFAULT 'prepared' CHECK (phase IN ('prepared', 'active', 'resolved', 'mission-complete')),
    stage_started_at_ms INTEGER,
    paused_at_ms INTEGER,
    accumulated_pause_ms INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_pause_ms >= 0),
    stage_resolved_at_ms INTEGER,
    created_at_ms INTEGER NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_teams (
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 10),
    campfire_id INTEGER NOT NULL,
    state_json TEXT NOT NULL,
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    completed_at_ms INTEGER,
    elapsed_ms INTEGER,
    stage_score INTEGER NOT NULL DEFAULT 0 CHECK (stage_score >= 0),
    updated_at_ms INTEGER NOT NULL,
    PRIMARY KEY (round_id, stage_number, campfire_id),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_commands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL,
    campfire_id INTEGER NOT NULL,
    assignment_id INTEGER NOT NULL,
    command_id TEXT NOT NULL,
    command_sequence INTEGER NOT NULL CHECK (command_sequence > 0),
    command_type TEXT NOT NULL CHECK (command_type IN ('move', 'action')),
    result_json TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL,
    UNIQUE (round_id, stage_number, campfire_id, command_id),
    UNIQUE (round_id, stage_number, assignment_id, command_sequence),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id),
    FOREIGN KEY (assignment_id) REFERENCES campfire_challenge_controller_assignments(id)
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_key TEXT NOT NULL UNIQUE,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL,
    campfire_id INTEGER NOT NULL,
    assignment_id INTEGER NOT NULL,
    youth_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    target_assignment_id INTEGER,
    target_campfire_id INTEGER,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id),
    FOREIGN KEY (assignment_id) REFERENCES campfire_challenge_controller_assignments(id),
    FOREIGN KEY (target_assignment_id) REFERENCES campfire_challenge_controller_assignments(id),
    FOREIGN KEY (target_campfire_id) REFERENCES small_groups(id)
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_stage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_key TEXT NOT NULL UNIQUE,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 10),
    scope TEXT NOT NULL CHECK (scope IN ('campfire', 'shared')),
    campfire_id INTEGER,
    elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms >= 0),
    participant_count INTEGER NOT NULL CHECK (participant_count > 0),
    participating_campfires_json TEXT NOT NULL,
    completed_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_mission_completions (
    round_id INTEGER PRIMARY KEY,
    total_active_elapsed_ms INTEGER NOT NULL CHECK (total_active_elapsed_ms >= 0),
    participant_count INTEGER NOT NULL CHECK (participant_count > 0),
    participating_campfires_json TEXT NOT NULL,
    cooperation_summary_json TEXT NOT NULL DEFAULT '[]',
    completed_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_completion_participants (
    round_id INTEGER NOT NULL,
    assignment_id INTEGER NOT NULL,
    youth_id INTEGER NOT NULL,
    campfire_id INTEGER NOT NULL,
    completed_at_ms INTEGER NOT NULL,
    PRIMARY KEY (round_id, assignment_id),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (assignment_id) REFERENCES campfire_challenge_controller_assignments(id),
    FOREIGN KEY (youth_id) REFERENCES youth(id),
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
);
CREATE TABLE IF NOT EXISTS campfire_game_badge_definitions (
    badge_key TEXT PRIMARY KEY,
    game_key TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS campfire_game_member_badges (
    youth_id INTEGER NOT NULL,
    badge_key TEXT NOT NULL,
    first_completed_at_ms INTEGER NOT NULL,
    latest_completed_at_ms INTEGER NOT NULL,
    completion_count INTEGER NOT NULL DEFAULT 1 CHECK (completion_count > 0),
    best_elapsed_ms INTEGER NOT NULL CHECK (best_elapsed_ms >= 0),
    best_highlights_json TEXT NOT NULL DEFAULT '[]',
    PRIMARY KEY (youth_id, badge_key),
    FOREIGN KEY (youth_id) REFERENCES youth(id),
    FOREIGN KEY (badge_key) REFERENCES campfire_game_badge_definitions(badge_key)
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_stage_variants (
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 10),
    variant_id TEXT NOT NULL,
    deterministic_seed INTEGER NOT NULL,
    selected_at_ms INTEGER NOT NULL,
    PRIMARY KEY (round_id, stage_number),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_variant_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 10),
    variant_id TEXT NOT NULL,
    deterministic_seed INTEGER NOT NULL,
    selected_at_ms INTEGER NOT NULL,
    UNIQUE (round_id, stage_number),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_carry_flame_teams_round_stage
ON campfire_challenge_carry_flame_teams (round_id, stage_number, completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_commands_assignment
ON campfire_challenge_carry_flame_commands (round_id, stage_number, assignment_id, command_sequence DESC);
CREATE INDEX IF NOT EXISTS idx_carry_flame_contributions_round_stage
ON campfire_challenge_carry_flame_contributions (round_id, stage_number, event_type);
CREATE INDEX IF NOT EXISTS idx_carry_flame_contributions_assignment
ON campfire_challenge_carry_flame_contributions (assignment_id, youth_id, event_type);
CREATE INDEX IF NOT EXISTS idx_carry_flame_stage_records_lookup
ON campfire_challenge_carry_flame_stage_records (stage_number, elapsed_ms, completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_stage_records_campfire
ON campfire_challenge_carry_flame_stage_records (campfire_id, stage_number, elapsed_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_mission_records
ON campfire_challenge_carry_flame_mission_completions (total_active_elapsed_ms, completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_completion_participants_youth
ON campfire_challenge_carry_flame_completion_participants (youth_id, completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_campfire_game_member_badges_lookup
ON campfire_game_member_badges (badge_key, best_elapsed_ms, latest_completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_variant_history_stage
ON campfire_challenge_carry_flame_variant_history (stage_number, id DESC);
`;

const FIVE_STAGE_ROUNDS_SQL = `CREATE TABLE campfire_challenge_carry_flame_rounds (
    round_id INTEGER PRIMARY KEY,
    stage_number INTEGER NOT NULL DEFAULT 1 CHECK (stage_number BETWEEN 1 AND 5),
    phase TEXT NOT NULL DEFAULT 'prepared' CHECK (phase IN ('prepared', 'active', 'resolved', 'mission-complete')),
    stage_started_at_ms INTEGER, paused_at_ms INTEGER,
    accumulated_pause_ms INTEGER NOT NULL DEFAULT 0 CHECK (accumulated_pause_ms >= 0),
    stage_resolved_at_ms INTEGER, created_at_ms INTEGER NOT NULL, updated_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE
)`;

const FIVE_STAGE_TEAMS_SQL = `CREATE TABLE campfire_challenge_carry_flame_teams (
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 5),
    campfire_id INTEGER NOT NULL, state_json TEXT NOT NULL,
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    completed_at_ms INTEGER, elapsed_ms INTEGER,
    stage_score INTEGER NOT NULL DEFAULT 0 CHECK (stage_score >= 0), updated_at_ms INTEGER NOT NULL,
    PRIMARY KEY (round_id, stage_number, campfire_id),
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
)`;

const TEN_STAGE_ROUNDS_SQL = FIVE_STAGE_ROUNDS_SQL.replace('BETWEEN 1 AND 5', 'BETWEEN 1 AND 10');
const TEN_STAGE_TEAMS_SQL = FIVE_STAGE_TEAMS_SQL.replace('BETWEEN 1 AND 5', 'BETWEEN 1 AND 10');
const TEN_STAGE_RECORDS_SQL = `CREATE TABLE campfire_challenge_carry_flame_stage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_key TEXT NOT NULL UNIQUE,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 10),
    scope TEXT NOT NULL CHECK (scope IN ('campfire', 'shared')),
    campfire_id INTEGER,
    elapsed_ms INTEGER NOT NULL CHECK (elapsed_ms >= 0),
    participant_count INTEGER NOT NULL CHECK (participant_count > 0),
    participating_campfires_json TEXT NOT NULL,
    completed_at_ms INTEGER NOT NULL,
    FOREIGN KEY (round_id) REFERENCES campfire_challenge_rounds(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
)`;

async function migrateCarryTheFlameToFiveStages(database) {
    const rows = await all(database, `SELECT name, sql FROM sqlite_master
        WHERE type = 'table' AND name IN ('campfire_challenge_carry_flame_rounds', 'campfire_challenge_carry_flame_teams')`);
    const byName = new Map(rows.map(row => [row.name, String(row.sql || '')]));
    const roundsOld = /BETWEEN\s+1\s+AND\s+3/i.test(byName.get('campfire_challenge_carry_flame_rounds') || '');
    const teamsOld = /BETWEEN\s+1\s+AND\s+3/i.test(byName.get('campfire_challenge_carry_flame_teams') || '');
    if (!roundsOld && !teamsOld) return { migrated: false };
    const normalizeForeignKeyViolations = rows => (rows || [])
        .map(row => ({
            table: String(row.table || ''),
            rowid: row.rowid === null || row.rowid === undefined ? null : Number(row.rowid),
            parent: String(row.parent || ''),
            fkid: Number(row.fkid)
        }))
        .sort((left, right) => {
            const a = JSON.stringify(left);
            const b = JSON.stringify(right);
            return a < b ? -1 : a > b ? 1 : 0;
        });

    // Staging may already contain unrelated historical FK violations.
    // Carry migration is allowed only when it leaves that exact baseline
    // unchanged. Any new, removed, or modified violation aborts the rebuild.
    const foreignKeyBaseline = normalizeForeignKeyViolations(
        await all(database, 'PRAGMA foreign_key_check')
    );

    const foreignKeyRow = await get(database, 'PRAGMA foreign_keys');
    const restoreForeignKeys = Number(
        foreignKeyRow &&
        (
            foreignKeyRow.foreign_keys ??
            Object.values(foreignKeyRow)[0]
        )
    ) === 1;

    if (restoreForeignKeys) {
        await exec(database, 'PRAGMA foreign_keys = OFF');
    }

    const statements = [];
    if (roundsOld) statements.push(
        FIVE_STAGE_ROUNDS_SQL.replace('TABLE campfire_challenge_carry_flame_rounds', 'TABLE campfire_challenge_carry_flame_rounds_v5_new'),
        `INSERT INTO campfire_challenge_carry_flame_rounds_v5_new
         SELECT round_id, stage_number, phase, stage_started_at_ms, paused_at_ms, accumulated_pause_ms,
                stage_resolved_at_ms, created_at_ms, updated_at_ms
         FROM campfire_challenge_carry_flame_rounds`,
        'DROP TABLE campfire_challenge_carry_flame_rounds',
        'ALTER TABLE campfire_challenge_carry_flame_rounds_v5_new RENAME TO campfire_challenge_carry_flame_rounds'
    );
    if (teamsOld) statements.push(
        FIVE_STAGE_TEAMS_SQL.replace('TABLE campfire_challenge_carry_flame_teams', 'TABLE campfire_challenge_carry_flame_teams_v5_new'),
        `INSERT INTO campfire_challenge_carry_flame_teams_v5_new
         SELECT round_id, stage_number, campfire_id, state_json, retry_count, completed_at_ms,
                elapsed_ms, stage_score, updated_at_ms
         FROM campfire_challenge_carry_flame_teams`,
        'DROP TABLE campfire_challenge_carry_flame_teams',
        'ALTER TABLE campfire_challenge_carry_flame_teams_v5_new RENAME TO campfire_challenge_carry_flame_teams'
    );
    try {
        await exec(database, 'BEGIN IMMEDIATE');
        await exec(database, `${statements.join(';\n')};`);
        const foreignKeyAfter = normalizeForeignKeyViolations(
            await all(database, 'PRAGMA foreign_key_check')
        );

        if (
            JSON.stringify(foreignKeyAfter) !==
            JSON.stringify(foreignKeyBaseline)
        ) {
            throw new Error(
                'Carry the Flame five-stage migration changed the foreign-key violation baseline.'
            );
        }

        await exec(database, 'COMMIT');
        if (restoreForeignKeys) await exec(database, 'PRAGMA foreign_keys = ON');
        return { migrated: true };
    } catch (error) {
        try { await exec(database, 'ROLLBACK'); } catch {}
        if (restoreForeignKeys) {
            try { await exec(database, 'PRAGMA foreign_keys = ON'); } catch {}
        }
        throw error;
    }
}

async function migrateCarryTheFlameToTenStages(database) {
    const rows = await all(database, `SELECT name, sql FROM sqlite_master
        WHERE type = 'table' AND name IN (
            'campfire_challenge_carry_flame_rounds',
            'campfire_challenge_carry_flame_teams',
            'campfire_challenge_carry_flame_stage_records'
        )`);
    const byName = new Map(rows.map(row => [row.name, String(row.sql || '')]));
    const needs = name => /BETWEEN\s+1\s+AND\s+(?:3|5)/i.test(byName.get(name) || '');
    const roundsOld = needs('campfire_challenge_carry_flame_rounds');
    const teamsOld = needs('campfire_challenge_carry_flame_teams');
    const recordsOld = needs('campfire_challenge_carry_flame_stage_records');
    if (!roundsOld && !teamsOld && !recordsOld) return { migrated: false };

    const normalize = values => (values || []).map(row => ({
        table: String(row.table || ''),
        rowid: row.rowid === null || row.rowid === undefined ? null : Number(row.rowid),
        parent: String(row.parent || ''),
        fkid: Number(row.fkid)
    })).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)));
    const baseline = normalize(await all(database, 'PRAGMA foreign_key_check'));
    const foreignKeyRow = await get(database, 'PRAGMA foreign_keys');
    const restoreForeignKeys = Number(foreignKeyRow && (foreignKeyRow.foreign_keys ?? Object.values(foreignKeyRow)[0])) === 1;
    if (restoreForeignKeys) await exec(database, 'PRAGMA foreign_keys = OFF');

    const statements = [];
    if (roundsOld) statements.push(
        TEN_STAGE_ROUNDS_SQL.replace('TABLE campfire_challenge_carry_flame_rounds', 'TABLE campfire_challenge_carry_flame_rounds_v10_new'),
        `INSERT INTO campfire_challenge_carry_flame_rounds_v10_new
         SELECT round_id, stage_number, phase, stage_started_at_ms, paused_at_ms, accumulated_pause_ms,
                stage_resolved_at_ms, created_at_ms, updated_at_ms
         FROM campfire_challenge_carry_flame_rounds`,
        'DROP TABLE campfire_challenge_carry_flame_rounds',
        'ALTER TABLE campfire_challenge_carry_flame_rounds_v10_new RENAME TO campfire_challenge_carry_flame_rounds'
    );
    if (teamsOld) statements.push(
        TEN_STAGE_TEAMS_SQL.replace('TABLE campfire_challenge_carry_flame_teams', 'TABLE campfire_challenge_carry_flame_teams_v10_new'),
        `INSERT INTO campfire_challenge_carry_flame_teams_v10_new
         SELECT round_id, stage_number, campfire_id, state_json, retry_count, completed_at_ms,
                elapsed_ms, stage_score, updated_at_ms
         FROM campfire_challenge_carry_flame_teams`,
        'DROP TABLE campfire_challenge_carry_flame_teams',
        'ALTER TABLE campfire_challenge_carry_flame_teams_v10_new RENAME TO campfire_challenge_carry_flame_teams'
    );
    if (recordsOld) statements.push(
        TEN_STAGE_RECORDS_SQL.replace('TABLE campfire_challenge_carry_flame_stage_records', 'TABLE campfire_challenge_carry_flame_stage_records_v10_new'),
        `INSERT INTO campfire_challenge_carry_flame_stage_records_v10_new
         SELECT id, record_key, round_id, stage_number, scope, campfire_id, elapsed_ms,
                participant_count, participating_campfires_json, completed_at_ms
         FROM campfire_challenge_carry_flame_stage_records`,
        'DROP TABLE campfire_challenge_carry_flame_stage_records',
        'ALTER TABLE campfire_challenge_carry_flame_stage_records_v10_new RENAME TO campfire_challenge_carry_flame_stage_records'
    );
    try {
        await exec(database, 'BEGIN IMMEDIATE');
        await exec(database, `${statements.join(';\n')};`);
        const after = normalize(await all(database, 'PRAGMA foreign_key_check'));
        if (JSON.stringify(after) !== JSON.stringify(baseline)) {
            throw new Error('Carry the Flame ten-stage migration changed the foreign-key violation baseline.');
        }
        await exec(database, 'COMMIT');
        if (restoreForeignKeys) await exec(database, 'PRAGMA foreign_keys = ON');
        return { migrated: true };
    } catch (error) {
        try { await exec(database, 'ROLLBACK'); } catch {}
        if (restoreForeignKeys) {
            try { await exec(database, 'PRAGMA foreign_keys = ON'); } catch {}
        }
        throw error;
    }
}

async function ensureCarryTheFlameSchema(database) {
    if (!database || typeof database.exec !== 'function') throw new TypeError('A SQLite database is required.');
    await migrateCarryTheFlameToFiveStages(database);
    await migrateCarryTheFlameToTenStages(database);
    await exec(database, SCHEMA_SQL);
    await run(database, `INSERT OR IGNORE INTO campfire_game_badge_definitions
        (badge_key, game_key, title, description, created_at_ms) VALUES (?, ?, ?, ?, ?)`, [
        'carry-the-flame', CarryTheFlame.MISSION_GAME_KEY, 'Carry the Flame',
        'Mission Completed', Date.now()
    ]);
}

function positiveInteger(value) {
    const number = typeof value === 'number' ? value : typeof value === 'string' && /^[1-9]\d*$/.test(value) ? Number(value) : NaN;
    return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function assertMissionRound(round, allowedStatuses = ['active', 'paused']) {
    if (!round || !positiveInteger(round.id)) throw new CarryTheFlameLiveError('A valid Challenge round is required.', 'CARRY_FLAME_ROUND_REQUIRED');
    if (round.game_key !== CarryTheFlame.MISSION_GAME_KEY) throw new CarryTheFlameLiveError('This round is not Carry the Flame.', 'CARRY_FLAME_GAME_KEY_MISMATCH', 409);
    if (allowedStatuses && !allowedStatuses.includes(round.status)) throw new CarryTheFlameLiveError('Carry the Flame is not available in this round state.', 'CARRY_FLAME_ROUND_STATE_MISMATCH', 409);
    return round;
}

function parseState(row) {
    try { return JSON.parse(row.state_json); }
    catch { throw new CarryTheFlameLiveError('Authoritative Keeper state is invalid.', 'CARRY_FLAME_STATE_INVALID', 500); }
}

function sharedUnityIsAuthoritativelyComplete(state) {
    if (!state || state.mode !== 'shared-unity' || state.completed !== true) return false;
    if (!Array.isArray(state.objectives) || state.objectives.length !== 1 || !Array.isArray(state.flames)) return false;
    const objective = state.objectives[0];
    const requiredFlames = positiveInteger(objective.required_flames);
    if (!requiredFlames || state.flames.length !== requiredFlames) return false;
    const deliveredFlameIds = new Set(state.flames
        .filter(flame => flame && flame.delivered === true && typeof flame.flame_id === 'string' && flame.flame_id)
        .map(flame => flame.flame_id));
    return objective.completed === true && objective.beacon_lit === true &&
        Number(objective.delivered_flames) === requiredFlames && deliveredFlameIds.size === requiredFlames;
}

function normalizeCommand(input) {
    const commandId = typeof input.command_id === 'string' ? input.command_id.trim() : '';
    const commandSequence = positiveInteger(input.command_sequence);
    if (commandId.length < 8 || commandId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(commandId) || !commandSequence) {
        throw new CarryTheFlameLiveError('A valid command ID and increasing sequence are required.', 'CARRY_FLAME_COMMAND_INVALID');
    }
    return { commandId, commandSequence };
}

function identityVersionForControllers(controllers) {
    let hash = 5381;
    for (const controller of (Array.isArray(controllers) ? controllers : [])) {
        const value = `${controller.id || ''}|${controller.name || ''}|${controller.profile_picture || ''};`;
        for (let index = 0; index < value.length; index += 1) hash = ((hash << 5) + hash) ^ value.charCodeAt(index);
    }
    return `identity-${(hash >>> 0).toString(36)}`;
}

function chooseEligibleVariant(stageNumber, historyRows, recentVariantId, roundId) {
    const catalog = CarryTheFlame.VARIANT_CATALOGS[String(stageNumber)] || [];
    if (!catalog.length) return null;
    const byId = new Map((historyRows || []).map(row => [row.variant_id, {
        uses: Number(row.uses || 0), last: Number(row.last_id || 0)
    }]));
    const minimumUses = Math.min(...catalog.map(item => byId.get(item.id)?.uses || 0));
    let eligible = catalog.filter(item => (byId.get(item.id)?.uses || 0) === minimumUses && item.id !== recentVariantId);
    if (!eligible.length) eligible = catalog.filter(item => item.id !== recentVariantId);
    if (!eligible.length) eligible = catalog.slice();
    eligible.sort((left, right) => ((byId.get(left.id)?.last || 0) - (byId.get(right.id)?.last || 0)) || left.id.localeCompare(right.id));
    return eligible[(Number(roundId) * 31 + Number(stageNumber) * 17) % eligible.length];
}

function createCarryTheFlameLiveService({ database, engineService, nowMs = () => Date.now() }) {
    if (!database || typeof database.run !== 'function') throw new TypeError('A SQLite database is required.');
    if (!engineService || typeof engineService.getControllerAssignment !== 'function' || typeof engineService.applyControllerScore !== 'function') {
        throw new TypeError('An authoritative Challenge engine service is required.');
    }

    let mutationTail = Promise.resolve();
    const runtimeTeams = new Map();
    const sharedRuntimes = new Map();
    const activeRounds = new Map();
    const sequenceByAssignment = new Map();

    // Continuous controller input must not require a SQLite lookup before
    // entering the authoritative physics runtime. Keep a bounded recent-result
    // cache so retransmitted Socket.IO commands remain idempotent in-process.
    const recentInputResults = new Map();
    const MAX_RECENT_INPUT_RESULTS = 2048;

    function serialize(operation) {
        const result = mutationTail.then(operation, operation);
        mutationTail = result.catch(() => {});
        return result;
    }

    function teamKey(roundId, stageNumber, campfireId) {
        return `${roundId}:${stageNumber}:${campfireId}`;
    }

    function worldKey(roundId, stageNumber) {
        return `${roundId}:${stageNumber}`;
    }

    function sequenceKey(roundId, stageNumber, assignmentId) {
        return `${roundId}:${stageNumber}:${assignmentId}`;
    }

    function inputCommandKey(
        roundId,
        stageNumber,
        assignmentId,
        commandId
    ) {
        return [
            roundId,
            stageNumber,
            assignmentId,
            commandId
        ].join(':');
    }

    function rememberInputResult(key, result) {
        recentInputResults.set(key, result);

        while (
            recentInputResults.size >
            MAX_RECENT_INPUT_RESULTS
        ) {
            const oldest =
                recentInputResults.keys().next().value;

            if (oldest === undefined) break;

            recentInputResults.delete(oldest);
        }
    }

    async function getRoundState(roundId) {
        return get(database, 'SELECT * FROM campfire_challenge_carry_flame_rounds WHERE round_id = ?', [roundId]);
    }

    async function ensureRoundState(round) {
        assertMissionRound(round, ['setup', 'active', 'paused', 'completed']);
        let state = await getRoundState(round.id);
        if (state) return state;
        const timestamp = Number(nowMs());
        await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_rounds
            (round_id, stage_number, phase, created_at_ms, updated_at_ms) VALUES (?, 1, 'prepared', ?, ?)`,
        [round.id, timestamp, timestamp]);
        state = await getRoundState(round.id);
        if (!state) throw new CarryTheFlameLiveError('Unable to initialize Carry the Flame.', 'CARRY_FLAME_STATE_MISSING', 500);
        return state;
    }

    async function assignmentsForCampfire(roundId, campfireId) {
        try {
            return await all(database, `SELECT a.id, a.youth_id, a.slot_number, a.campfire_id, a.round_id, a.challenge_id,
                y.name, y.profile_picture
                FROM campfire_challenge_controller_assignments a
                JOIN youth y ON y.id = a.youth_id
                WHERE a.round_id = ? AND a.campfire_id = ? AND a.released_at IS NULL ORDER BY a.slot_number`, [roundId, campfireId]);
        } catch (error) {
            if (!/no such table: youth|no such column: y\./i.test(String(error && error.message))) throw error;
            return all(database, `SELECT id, youth_id, slot_number, campfire_id, round_id, challenge_id
                FROM campfire_challenge_controller_assignments
                WHERE round_id = ? AND campfire_id = ? AND released_at IS NULL ORDER BY slot_number`, [roundId, campfireId]);
        }
    }

    function identityAssignment(assignment) {
        const name = String(assignment.name || '').trim() || `Keeper ${Number(assignment.slot_number)}`;
        return {
            ...assignment,
            name,
            initials: CarryTheFlame.initialsForName(name),
            profile_picture: CarryTheFlame.safeProfilePicture(assignment.profile_picture)
        };
    }

    async function participatingTeams(round) {
        return all(database, `SELECT t.campfire_id, g.name FROM campfire_challenge_teams t
            JOIN small_groups g ON g.id = t.campfire_id WHERE t.challenge_id = ? ORDER BY lower(g.name), g.id`, [round.challenge_id]);
    }

    async function teamRow(roundId, stageNumber, campfireId) {
        return get(database, `SELECT * FROM campfire_challenge_carry_flame_teams
            WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [roundId, stageNumber, campfireId]);
    }

    async function selectStageVariant(roundId, stageNumber) {
        const existing = await get(database, `SELECT variant_id, deterministic_seed
            FROM campfire_challenge_carry_flame_stage_variants
            WHERE round_id = ? AND stage_number = ?`, [roundId, stageNumber]);
        if (existing) return { id: existing.variant_id, seed: Number(existing.deterministic_seed) };

        const catalog = CarryTheFlame.VARIANT_CATALOGS[String(stageNumber)] || [];
        if (!catalog.length) throw new CarryTheFlameLiveError('No validated stage variants are available.', 'CARRY_FLAME_VARIANTS_MISSING', 500);
        const history = await all(database, `SELECT variant_id, COUNT(*) AS uses, MAX(id) AS last_id
            FROM campfire_challenge_carry_flame_variant_history
            WHERE stage_number = ? GROUP BY variant_id`, [stageNumber]);
        const recent = await get(database, `SELECT variant_id FROM campfire_challenge_carry_flame_variant_history
            WHERE stage_number = ? ORDER BY id DESC LIMIT 1`, [stageNumber]);
        const chosen = chooseEligibleVariant(stageNumber, history, recent?.variant_id || null, roundId);
        const timestamp = Number(nowMs());
        await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_stage_variants
            (round_id, stage_number, variant_id, deterministic_seed, selected_at_ms)
            VALUES (?, ?, ?, ?, ?)`, [roundId, stageNumber, chosen.id, chosen.seed, timestamp]);
        await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_variant_history
            (round_id, stage_number, variant_id, deterministic_seed, selected_at_ms)
            VALUES (?, ?, ?, ?, ?)`, [roundId, stageNumber, chosen.id, chosen.seed, timestamp]);
        const selected = await get(database, `SELECT variant_id, deterministic_seed
            FROM campfire_challenge_carry_flame_stage_variants WHERE round_id = ? AND stage_number = ?`, [roundId, stageNumber]);
        return { id: selected.variant_id, seed: Number(selected.deterministic_seed) };
    }

    function timing(roundState, timestamp = Number(nowMs())) {
        const started = Number(roundState.stage_started_at_ms || 0);
        if (!started) return { elapsedMs: 0, remainingMs: CarryTheFlame.STAGE_DURATION_MS };
        const stoppedAt = roundState.phase === PHASE_RESOLVED || roundState.phase === PHASE_COMPLETE
            ? Number(roundState.stage_resolved_at_ms || timestamp)
            : roundState.paused_at_ms !== null ? Number(roundState.paused_at_ms) : timestamp;
        const elapsedMs = Math.max(0, stoppedAt - started - Number(roundState.accumulated_pause_ms || 0));
        return { elapsedMs, remainingMs: Math.max(0, CarryTheFlame.STAGE_DURATION_MS - elapsedMs) };
    }

    async function initializeStageTeams(round, roundState) {
        const teams = await participatingTeams(round);
        if (!teams.length) throw new CarryTheFlameLiveError('Carry the Flame requires participating Campfires.', 'CARRY_FLAME_TEAMS_REQUIRED', 409);
        const timestamp = Number(nowMs());
        const configuredTeams = [];
        for (const team of teams) {
            const assignments = (await assignmentsForCampfire(round.id, team.campfire_id)).map(identityAssignment);
            if (assignments.length < 3 || assignments.length > 5) throw new CarryTheFlameLiveError(`${team.name || 'Each Campfire'} needs 3–5 active controllers.`, 'CARRY_FLAME_CONTROLLER_RANGE', 409);
            configuredTeams.push({ ...team, playerCount: assignments.length, assignments });
        }
        const stageNumber = Number(roundState.stage_number);
        const variant = await selectStageVariant(round.id, stageNumber);
        const stage = CarryTheFlame.getSharedStage(stageNumber, configuredTeams, variant.id);
        const state = Physics.createSharedInitialState(stage, configuredTeams);
        const runtime = {
            round, stage, state, lastTickMs: timestamp, accumulatorMs: 0,
            lastPersistedAtMs: timestamp, completedPersisted: false, persistedCampfires: new Set()
        };
        sharedRuntimes.set(worldKey(round.id, stageNumber), runtime);
        for (const team of configuredTeams) {
            await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_teams
                (round_id, stage_number, campfire_id, state_json, retry_count, stage_score, updated_at_ms)
                VALUES (?, ?, ?, ?, 0, 0, ?)`, [round.id, stageNumber, team.campfire_id, JSON.stringify(state), timestamp]);
            runtimeTeams.set(teamKey(round.id, stageNumber, team.campfire_id), runtime);
        }
        return teams;
    }

    async function hydrateRuntime(round, roundState, campfireId) {
        const key = teamKey(round.id, roundState.stage_number, campfireId);
        if (runtimeTeams.has(key)) return runtimeTeams.get(key);
        const stageNumber = Number(roundState.stage_number);
        const sharedKey = worldKey(round.id, stageNumber);
        if (sharedRuntimes.has(sharedKey)) return sharedRuntimes.get(sharedKey);
        const teams = await participatingTeams(round);
        const configuredTeams = [];
        for (const team of teams) {
            const assignments = (await assignmentsForCampfire(round.id, team.campfire_id)).map(identityAssignment);
            configuredTeams.push({ ...team, playerCount: assignments.length, assignments });
        }
        const variant = await selectStageVariant(round.id, stageNumber);
        const stage = CarryTheFlame.getSharedStage(stageNumber, configuredTeams, variant.id);
        const rows = await all(database, `SELECT * FROM campfire_challenge_carry_flame_teams
            WHERE round_id = ? AND stage_number = ? ORDER BY campfire_id`, [round.id, stageNumber]);
        if (!rows.length) return null;
        let state = parseState(rows[0]);
        if (![4, 5].includes(Number(state.version)) || !state.shared_world || Number(state.stage_number) !== stageNumber) {
            state = Physics.createSharedInitialState(stage, configuredTeams);
        } else {
            state = Physics.upgradeSharedState(stage, state);
        }
        for (const assignment of configuredTeams.flatMap(team => team.assignments)) {
            const keyForSequence = sequenceKey(round.id, roundState.stage_number, assignment.id);
            if (!sequenceByAssignment.has(keyForSequence)) {
                const latest = await get(database, `SELECT MAX(command_sequence) AS latest
                    FROM campfire_challenge_carry_flame_commands
                    WHERE round_id = ? AND stage_number = ? AND assignment_id = ?`,
                [round.id, roundState.stage_number, assignment.id]);
                sequenceByAssignment.set(keyForSequence, Number(latest && latest.latest || 0));
            }
        }
        const timestamp = Number(nowMs());
        const runtime = {
            round, stage, state,
            lastTickMs: timestamp, accumulatorMs: 0, lastPersistedAtMs: timestamp,
            completedPersisted: rows.every(item => item.completed_at_ms !== null) &&
                (state.mode !== 'shared-unity' || sharedUnityIsAuthoritativelyComplete(state)),
            persistedCampfires: new Set(rows.filter(item => item.completed_at_ms !== null).map(item => Number(item.campfire_id)))
        };
        sharedRuntimes.set(sharedKey, runtime);
        for (const team of configuredTeams) runtimeTeams.set(teamKey(round.id, stageNumber, team.campfire_id), runtime);
        return runtime;
    }

    async function persistRuntime(runtime, force = false) {
        const timestamp = Number(nowMs());
        if (!force && timestamp - runtime.lastPersistedAtMs < CHECKPOINT_PERSIST_MS) return;
        if (runtime.state.shared_world) {
            const serialized = JSON.stringify(runtime.state);
            if (runtime.state.mode === 'shared-unity') {
                await run(database, `UPDATE campfire_challenge_carry_flame_teams
                    SET state_json = ?, retry_count = ?, updated_at_ms = ?
                    WHERE round_id = ? AND stage_number = ?`, [
                    serialized, Number(runtime.state.retry_count || 0), timestamp,
                    runtime.round.id, runtime.stage.number
                ]);
            } else {
                for (const objective of runtime.state.objectives) {
                    await run(database, `UPDATE campfire_challenge_carry_flame_teams
                        SET state_json = ?, retry_count = ?, updated_at_ms = ?
                        WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [
                        serialized, Number(objective.retry_count || 0), timestamp,
                        runtime.round.id, runtime.stage.number, objective.campfire_id
                    ]);
                }
            }
            runtime.lastPersistedAtMs = timestamp;
            return;
        }
        await run(database, `UPDATE campfire_challenge_carry_flame_teams
            SET state_json = ?, retry_count = ?, updated_at_ms = ?
            WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [
            JSON.stringify(runtime.state), Number(runtime.state.retry_count || 0), timestamp,
            runtime.round.id, runtime.stage.number, runtime.campfireId
        ]);
        runtime.lastPersistedAtMs = timestamp;
    }

    async function scoreCompletion(runtime, roundState) {
        if (runtime.state.shared_world) {
            const currentTiming = timing(roundState);
            const timestamp = Number(runtime.state.completed_at_ms || nowMs());
            const teams = runtime.stage.teams || [];
            const completedCampfires = runtime.state.mode === 'shared-unity'
                ? (sharedUnityIsAuthoritativelyComplete(runtime.state)
                    ? teams.map(team => Number(team.campfire_id))
                    : [])
                : runtime.state.objectives.filter(objective => objective.completed).map(objective => Number(objective.campfire_id));
            for (const campfireId of completedCampfires) {
                if (runtime.persistedCampfires.has(campfireId)) continue;
                const objective = Physics.sharedObjective(runtime.state, campfireId);
                const competitiveScore = runtime.stage.number <= 5
                    ? CarryTheFlame.calculateStageScore({
                        remainingMs: currentTiming.remainingMs,
                        retryCount: Number(objective?.retry_count ?? runtime.state.retry_count ?? 0),
                        completed: true
                    })
                    : 0;
                await run(database, `UPDATE campfire_challenge_carry_flame_teams SET
                    state_json = ?, retry_count = ?, completed_at_ms = COALESCE(completed_at_ms, ?),
                    elapsed_ms = COALESCE(elapsed_ms, ?), stage_score = CASE WHEN completed_at_ms IS NULL THEN ? ELSE stage_score END, updated_at_ms = ?
                    WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [
                    JSON.stringify(runtime.state), Number(objective?.retry_count ?? runtime.state.retry_count ?? 0), timestamp,
                    currentTiming.elapsedMs, competitiveScore, Number(nowMs()), runtime.round.id, runtime.stage.number, campfireId
                ]);
                if (runtime.state.mode !== 'shared-unity') {
                    const participantCount = runtime.state.keepers.filter(keeper => Number(keeper.campfire_id) === campfireId).length;
                    await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_stage_records
                        (record_key, round_id, stage_number, scope, campfire_id, elapsed_ms, participant_count,
                         participating_campfires_json, completed_at_ms) VALUES (?, ?, ?, 'campfire', ?, ?, ?, ?, ?)`, [
                        `round:${runtime.round.id}:stage:${runtime.stage.number}:campfire:${campfireId}`,
                        runtime.round.id, runtime.stage.number, campfireId, currentTiming.elapsedMs,
                        participantCount, JSON.stringify([campfireId]), timestamp
                    ]);
                }
                runtime.persistedCampfires.add(campfireId);
            }
            const authoritativeCompletion = runtime.state.mode === 'shared-unity'
                ? sharedUnityIsAuthoritativelyComplete(runtime.state)
                : runtime.state.completed === true;
            runtime.completedPersisted = Boolean(authoritativeCompletion && runtime.persistedCampfires.size === teams.length);
            if (runtime.completedPersisted) {
                const campfireIds = teams.map(team => Number(team.campfire_id));
                await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_stage_records
                    (record_key, round_id, stage_number, scope, campfire_id, elapsed_ms, participant_count,
                     participating_campfires_json, completed_at_ms) VALUES (?, ?, ?, 'shared', NULL, ?, ?, ?, ?)`, [
                    `round:${runtime.round.id}:stage:${runtime.stage.number}:shared`, runtime.round.id,
                    runtime.stage.number, currentTiming.elapsedMs, runtime.state.keepers.length,
                    JSON.stringify(campfireIds), timestamp
                ]);
            }
            return runtime.completedPersisted;
        }
        if (!runtime.state.completed || runtime.completedPersisted) return false;
        const currentTiming = timing(roundState);
        const score = CarryTheFlame.calculateStageScore({
            remainingMs: currentTiming.remainingMs,
            retryCount: runtime.state.retry_count,
            completed: true
        });
        const scorer = runtime.state.keepers.find(keeper => keeper.required_for_exit) || runtime.state.keepers[0];
        await engineService.applyControllerScore(runtime.round.id, {
            assignment_id: scorer.assignment_id,
            event_key: `carry-flame:${runtime.round.id}:stage:${runtime.stage.number}:campfire:${runtime.campfireId}`,
            delta: score
        }, { youthId: scorer.youth_id });
        const timestamp = Number(runtime.state.completed_at_ms || nowMs());
        await run(database, `UPDATE campfire_challenge_carry_flame_teams SET
            state_json = ?, retry_count = ?, completed_at_ms = COALESCE(completed_at_ms, ?),
            elapsed_ms = COALESCE(elapsed_ms, ?), stage_score = CASE WHEN completed_at_ms IS NULL THEN ? ELSE stage_score END,
            updated_at_ms = ? WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [
            JSON.stringify(runtime.state), runtime.state.retry_count, timestamp,
            currentTiming.elapsedMs, score, Number(nowMs()), runtime.round.id, runtime.stage.number, runtime.campfireId
        ]);
        runtime.completedPersisted = true;
        return true;
    }

    async function recordContributionEvents(runtime, events) {
        if (!runtime.state.shared_world || !Array.isArray(events) || !events.length) return;
        const meaningful = new Set([
            'flame_pickup', 'flame_handoff', 'beacon_delivery', 'stack_assist', 'platform_assist',
            'rescue_assist', 'plate_assist', 'gate_assist', 'bridge_assist', 'path_opener'
        ]);
        for (const event of events) {
            if (!meaningful.has(event.type) || !positiveInteger(event.assignment_id)) continue;
            const keeper = runtime.state.keepers.find(item => Number(item.assignment_id) === Number(event.assignment_id));
            if (!keeper) continue;
            const context = [
                event.context_key || event.target_assignment_id || 'once',
                event.target_campfire_id || event.campfire_id || 'team'
            ].join(':');
            const eventKey = [runtime.round.id, runtime.stage.number, event.type, event.assignment_id, context].join(':');
            const metadata = {
                cross_campfire: Boolean(event.cross_campfire),
                context_key: event.context_key || null
            };
            await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_contributions
                (event_key, round_id, stage_number, campfire_id, assignment_id, youth_id, event_type,
                 target_assignment_id, target_campfire_id, metadata_json, created_at_ms)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                eventKey, runtime.round.id, runtime.stage.number, Number(event.campfire_id || keeper.campfire_id),
                keeper.assignment_id, keeper.youth_id, event.type,
                positiveInteger(event.target_assignment_id), positiveInteger(event.target_campfire_id),
                JSON.stringify(metadata), Number(nowMs())
            ]);
            if (event.cross_campfire) {
                await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_contributions
                    (event_key, round_id, stage_number, campfire_id, assignment_id, youth_id, event_type,
                     target_assignment_id, target_campfire_id, metadata_json, created_at_ms)
                    VALUES (?, ?, ?, ?, ?, ?, 'cross_campfire_assist', ?, ?, ?, ?)`, [
                    `${eventKey}:cross`, runtime.round.id, runtime.stage.number,
                    Number(event.campfire_id || keeper.campfire_id), keeper.assignment_id, keeper.youth_id,
                    positiveInteger(event.target_assignment_id), positiveInteger(event.target_campfire_id),
                    JSON.stringify(metadata), Number(nowMs())
                ]);
            }
        }
    }

    function simulateRuntime(runtime, targetMs) {
        const elapsed = Math.max(0, targetMs - runtime.lastTickMs);
        runtime.lastTickMs = targetMs;
        runtime.accumulatorMs += Math.min(elapsed, 1000);
        const events = [];
        let steps = 0;
        while (runtime.accumulatorMs >= CarryTheFlame.SIMULATION_STEP_MS && steps < CarryTheFlame.SIMULATION_HZ) {
            const result = runtime.state.shared_world
                ? Physics.simulateSharedStep(runtime.stage, runtime.state, CarryTheFlame.SIMULATION_STEP_MS, targetMs - runtime.accumulatorMs + CarryTheFlame.SIMULATION_STEP_MS)
                : Physics.simulateStep(runtime.stage, runtime.state, CarryTheFlame.SIMULATION_STEP_MS, targetMs - runtime.accumulatorMs + CarryTheFlame.SIMULATION_STEP_MS);
            runtime.state = result.state;
            events.push(...result.events);
            runtime.accumulatorMs -= CarryTheFlame.SIMULATION_STEP_MS;
            steps += 1;
            if (runtime.state.completed) break;
        }
        return events;
    }

    async function resolveRoundIfNeeded(round, roundState) {
        if (roundState.phase !== PHASE_ACTIVE) return roundState;
        const rows = await all(database, `SELECT completed_at_ms, state_json
            FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = ?`, [round.id, roundState.stage_number]);
        let allRowsCompleted = rows.length > 0 && rows.every(row => row.completed_at_ms !== null);
        if (allRowsCompleted) {
            const states = rows.map(parseState);
            if (states.some(state => state.mode === 'shared-unity')) {
                allRowsCompleted = states.every(sharedUnityIsAuthoritativelyComplete);
            }
        }
        const expired = timing(roundState).remainingMs <= 0;
        if (allRowsCompleted || expired) {
            const timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET phase = 'resolved',
                stage_resolved_at_ms = ?, updated_at_ms = ? WHERE round_id = ? AND phase = 'active'`, [timestamp, timestamp, round.id]);
            activeRounds.delete(Number(round.id));
            return getRoundState(round.id);
        }
        return roundState;
    }

    async function advanceRound(round, roundState) {
        if (roundState.phase !== PHASE_ACTIVE || roundState.paused_at_ms !== null) return false;
        const timestamp = Number(nowMs());
        if (timing(roundState, timestamp).remainingMs <= 0) {
            await resolveRoundIfNeeded(round, roundState);
            return true;
        }
        const rows = await all(database, `SELECT campfire_id FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = ?`, [round.id, roundState.stage_number]);
        if (rows.length) {
            const runtime = await hydrateRuntime(round, roundState, rows[0].campfire_id);
            if (!runtime || runtime.completedPersisted) {
                await resolveRoundIfNeeded(round, roundState);
                return false;
            }
            let changed = false;
            const expired = Physics.expireSharedDisconnects(runtime.state, timestamp, CarryTheFlame.RECONNECT_GRACE_MS);
            if (expired.changed) {
                runtime.state = expired.state;
                changed = true;
            }
            const events = simulateRuntime(runtime, timestamp);
            if (events.length) changed = true;
            await recordContributionEvents(runtime, events);
            await scoreCompletion(runtime, roundState);
            await persistRuntime(runtime, events.length > 0 || runtime.state.completed);
            await resolveRoundIfNeeded(round, roundState);
            return changed || rows.length > 0;
        }
        return false;
    }

    async function tickActive() {
        return serialize(async () => {
            const challengeIds = new Set();
            for (const [roundId, round] of activeRounds) {
                const roundState = await getRoundState(roundId);
                if (!roundState || roundState.phase !== PHASE_ACTIVE) { activeRounds.delete(roundId); continue; }
                if (await advanceRound(round, roundState)) challengeIds.add(Number(round.challenge_id));
            }
            return [...challengeIds];
        });
    }

    async function requireController(round, assignmentId, actor) {
        const id = positiveInteger(assignmentId), youthId = positiveInteger(actor && actor.youthId);
        if (!id || !youthId) throw new CarryTheFlameLiveError('A valid controller assignment is required.', 'CARRY_FLAME_CONTROLLER_REQUIRED', 403);
        const assignment = await engineService.getControllerAssignment(id);
        if (Number(assignment.round_id) !== Number(round.id) || Number(assignment.challenge_id) !== Number(round.challenge_id)) throw new CarryTheFlameLiveError('Controller assignment belongs to another round.', 'CARRY_FLAME_ASSIGNMENT_MISMATCH', 403);
        if (Number(assignment.youth_id) !== youthId) throw new CarryTheFlameLiveError('This Keeper belongs to another member.', 'CARRY_FLAME_CONTROLLER_IDENTITY_MISMATCH', 403);
        return assignment;
    }

    async function existingCommand(round, roundState, assignment, commandId) {
        return get(database, `SELECT result_json FROM campfire_challenge_carry_flame_commands
            WHERE round_id = ? AND stage_number = ? AND campfire_id = ? AND command_id = ?`,
        [round.id, roundState.stage_number, assignment.campfire_id, commandId]);
    }

    async function assertFreshSequence(round, roundState, assignment, sequence) {
        const key = sequenceKey(round.id, roundState.stage_number, assignment.id);
        let latest = sequenceByAssignment.get(key);
        if (latest === undefined) {
            const row = await get(database, `SELECT MAX(command_sequence) AS latest FROM campfire_challenge_carry_flame_commands
                WHERE round_id = ? AND stage_number = ? AND assignment_id = ?`, [round.id, roundState.stage_number, assignment.id]);
            latest = Number(row && row.latest || 0);
        }
        if (sequence <= latest) throw new CarryTheFlameLiveError('This Keeper input is stale.', 'CARRY_FLAME_STALE_COMMAND', 409);
        sequenceByAssignment.set(key, sequence);
    }

    async function recordCommand({ round, roundState, assignment, command, type, result }) {
        await run(database, `INSERT INTO campfire_challenge_carry_flame_commands
            (round_id, stage_number, campfire_id, assignment_id, command_id, command_sequence, command_type, result_json, created_at_ms)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [round.id, roundState.stage_number, assignment.campfire_id, assignment.id,
            command.commandId, command.commandSequence, type, JSON.stringify(result), Number(nowMs())]);
    }

    async function startStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active']);
            let roundState = await ensureRoundState(round);
            if (roundState.phase !== PHASE_PREPARED) throw new CarryTheFlameLiveError('The current stage is not prepared.', 'CARRY_FLAME_STAGE_NOT_PREPARED', 409);
            await initializeStageTeams(round, roundState);
            const timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET phase = 'active', stage_started_at_ms = ?,
                paused_at_ms = NULL, accumulated_pause_ms = 0, stage_resolved_at_ms = NULL, updated_at_ms = ?
                WHERE round_id = ? AND phase = 'prepared'`, [timestamp, timestamp, round.id]);
            activeRounds.set(Number(round.id), round);
            return { stage_number: Number(roundState.stage_number), phase: PHASE_ACTIVE, deadline_at_ms: timestamp + CarryTheFlame.STAGE_DURATION_MS };
        });
    }

    function realtimeInput(
        round,
        assignment,
        input,
        actor
    ) {
        assertMissionRound(
            round,
            ['active']
        );

        const stageNumber =
            positiveInteger(
                input &&
                input.stage_number
            );

        const assignmentId =
            positiveInteger(
                assignment &&
                assignment.id
            );

        const youthId =
            positiveInteger(
                actor &&
                actor.youthId
            );

        if (
            !stageNumber ||
            !assignmentId ||
            !youthId
        ) {
            throw new CarryTheFlameLiveError(
                'A valid realtime Keeper context is required.',
                'CARRY_FLAME_CONTROLLER_REQUIRED',
                403
            );
        }

        if (
            Number(assignment.round_id) !==
                Number(round.id) ||
            Number(assignment.challenge_id) !==
                Number(round.challenge_id)
        ) {
            throw new CarryTheFlameLiveError(
                'Controller assignment belongs to another round.',
                'CARRY_FLAME_ASSIGNMENT_MISMATCH',
                403
            );
        }

        if (
            Number(assignment.youth_id) !==
            youthId
        ) {
            throw new CarryTheFlameLiveError(
                'This Keeper belongs to another member.',
                'CARRY_FLAME_CONTROLLER_IDENTITY_MISMATCH',
                403
            );
        }

        const command =
            normalizeCommand(
                input || {}
            );

        const recentInputKey =
            inputCommandKey(
                round.id,
                stageNumber,
                assignmentId,
                command.commandId
            );

        const cachedResult =
            recentInputResults.get(
                recentInputKey
            );

        if (cachedResult) {
            return {
                ...cachedResult,
                duplicate: true
            };
        }

        const keyForSequence =
            sequenceKey(
                round.id,
                stageNumber,
                assignmentId
            );

        const latestSequence =
            Number(
                sequenceByAssignment.get(
                    keyForSequence
                ) || 0
            );

        if (
            command.commandSequence <=
            latestSequence
        ) {
            throw new CarryTheFlameLiveError(
                'This Keeper input is stale.',
                'CARRY_FLAME_STALE_COMMAND',
                409
            );
        }

        const runtime =
            runtimeTeams.get(
                teamKey(
                    round.id,
                    stageNumber,
                    assignment.campfire_id
                )
            );

        if (!runtime) {
            throw new CarryTheFlameLiveError(
                'This Campfire realtime stage is not ready.',
                'CARRY_FLAME_TEAM_STATE_MISSING',
                409
            );
        }

        if (
            Number(runtime.stage.number) !==
            stageNumber
        ) {
            throw new CarryTheFlameLiveError(
                'This input targets a stale stage.',
                'CARRY_FLAME_STAGE_MISMATCH',
                409
            );
        }

        if (runtime.completedPersisted) {
            throw new CarryTheFlameLiveError(
                'This Campfire already completed the stage.',
                'CARRY_FLAME_TEAM_COMPLETED',
                409
            );
        }

        const keeper =
            runtime.state.keepers.find(
                item =>
                    Number(
                        item.assignment_id
                    ) ===
                    assignmentId
            );

        if (!keeper) {
            throw new CarryTheFlameLiveError(
                'This assignment is not a Keeper in the current stage.',
                'CARRY_FLAME_KEEPER_MISMATCH',
                403
            );
        }

        if (
            keeper.disconnected_at_ms !==
            null
        ) {
            keeper.disconnected_at_ms =
                null;

            keeper.disconnected_expired =
                false;

            keeper.required_for_exit =
                true;
        }

        const domain =
            Physics.setInput(
                runtime.state,
                assignmentId,
                input.control,
                input.pressed
            );

        runtime.state =
            domain.state;

        sequenceByAssignment.set(
            keyForSequence,
            command.commandSequence
        );

        const result = {
            accepted:
                Boolean(
                    domain.accepted
                ),

            reason:
                domain.reason,

            recipient_assignment_id:
                null,

            stage_number:
                stageNumber,

            campfire_id:
                Number(
                    assignment.campfire_id
                ),

            retry_count:
                Number(
                    runtime.state
                        .retry_count || 0
                ),

            completed:
                Boolean(
                    runtime.state.completed
                ),

            stage_score:
                0
        };

        rememberInputResult(
            recentInputKey,
            result
        );

        /*
         * Movement input is intentionally ephemeral.
         *
         * Do NOT write every joystick or Jump edge to SQLite.
         * Authoritative runtime state is checkpointed separately by
         * the simulation loop.
         */
        activeRounds.set(
            Number(round.id),
            round
        );

        return {
            ...result,
            duplicate: false
        };
    }

    async function applyControllerCommand(round, input, actor, kind) {
        return serialize(async () => {
            assertMissionRound(round, ['active']);
            let roundState = await ensureRoundState(round);
            if (roundState.phase !== PHASE_ACTIVE || roundState.paused_at_ms !== null) throw new CarryTheFlameLiveError('The current stage is not accepting input.', 'CARRY_FLAME_STAGE_NOT_ACTIVE', 409);
            if (Number(input && input.stage_number) !== Number(roundState.stage_number)) throw new CarryTheFlameLiveError('This input targets a stale stage.', 'CARRY_FLAME_STAGE_MISMATCH', 409);
            const command = normalizeCommand(input || {});
            const assignment = await requireController(round, input && input.assignment_id, actor);
            // Continuous movement input is intentionally idempotent and
            // latency-sensitive. Durable duplicate lookup remains required for
            // discrete actions such as Pass Flame, but movement must not wait
            // for a SQLite round trip before reaching the physics runtime.
            let recentInputKey = null;

            if (kind === 'input') {
                recentInputKey = inputCommandKey(
                    round.id,
                    roundState.stage_number,
                    assignment.id,
                    command.commandId
                );

                const cachedInputResult =
                    recentInputResults.get(
                        recentInputKey
                    );

                if (cachedInputResult) {
                    return {
                        ...cachedInputResult,
                        duplicate: true
                    };
                }
            } else {
                const duplicate =
                    await existingCommand(
                        round,
                        roundState,
                        assignment,
                        command.commandId
                    );

                if (duplicate) {
                    return {
                        ...JSON.parse(
                            duplicate.result_json
                        ),
                        duplicate: true
                    };
                }
            }

            await assertFreshSequence(
                round,
                roundState,
                assignment,
                command.commandSequence
            );
            const runtime = await hydrateRuntime(round, roundState, assignment.campfire_id);
            if (!runtime) throw new CarryTheFlameLiveError('This Campfire has no active stage state.', 'CARRY_FLAME_TEAM_STATE_MISSING', 409);
            if (runtime.completedPersisted) throw new CarryTheFlameLiveError('This Campfire already completed the stage.', 'CARRY_FLAME_TEAM_COMPLETED', 409);
            const keeper = runtime.state.keepers.find(item => Number(item.assignment_id) === Number(assignment.id));
            if (!keeper) throw new CarryTheFlameLiveError('This assignment is not a Keeper in the current stage.', 'CARRY_FLAME_KEEPER_MISMATCH', 403);
            if (keeper.disconnected_at_ms !== null) {
                keeper.disconnected_at_ms = null;
                keeper.disconnected_expired = false;
                keeper.required_for_exit = true;
            }
            const domain = kind === 'input'
                ? Physics.setInput(runtime.state, assignment.id, input.control, input.pressed)
                : kind === 'role-action'
                    ? Physics.applyRoleAction(runtime.stage, runtime.state, assignment.id, input.action)
                    : runtime.state.shared_world
                        ? Physics.passSharedFlame(runtime.stage, runtime.state, assignment.id, Number(nowMs()))
                        : Physics.passFlame(runtime.stage, runtime.state, assignment.id);
            runtime.state = domain.state;

            // A game-controller press/release must acknowledge from memory,
            // not after forced SQLite persistence. The regular simulation
            // checkpoint persists runtime state at the bounded checkpoint
            // interval. Discrete Pass Flame remains durable before ACK.
            if (kind !== 'input') {
                await persistRuntime(runtime, true);
                if (domain.event) await recordContributionEvents(runtime, [domain.event]);
            }

            const result = {
                accepted: Boolean(domain.accepted),
                reason: domain.reason,
                recipient_assignment_id:
                    domain.recipient_assignment_id || null,
                stage_number: Number(roundState.stage_number),
                campfire_id: Number(assignment.campfire_id),
                retry_count: Number(runtime.state.retry_count || 0),
                completed: Boolean(runtime.state.completed),
                stage_score: 0
            };

            if (kind === 'input') {
                // Make retransmitted input idempotent immediately in memory.
                rememberInputResult(
                    recentInputKey,
                    result
                );

                // Movement edges are deliberately not durable history. The
                // bounded checkpoint owns persistence away from the ACK path.
            } else {
                await recordCommand({
                    round,
                    roundState,
                    assignment,
                    command,
                    type: 'action',
                    result
                });
            }

            activeRounds.set(Number(round.id), round);
            return { ...result, duplicate: false };
        });
    }

    const input = (round, payload, actor) => applyControllerCommand(round, payload, actor, 'input');
    const passFlame = (round, payload, actor) => applyControllerCommand(round, payload, actor, 'pass');
    const roleAction = (round, payload, actor) => applyControllerCommand(round, payload, actor, 'role-action');

    async function pauseStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active']);
            const state = await ensureRoundState(round);
            if (state.phase !== PHASE_ACTIVE) throw new CarryTheFlameLiveError('Only an active stage can be paused.', 'CARRY_FLAME_STAGE_NOT_ACTIVE', 409);
            const timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET paused_at_ms = COALESCE(paused_at_ms, ?), updated_at_ms = ? WHERE round_id = ?`, [timestamp, timestamp, round.id]);
            return { paused: true };
        });
    }

    async function resumeStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const state = await ensureRoundState(round);
            if (state.phase !== PHASE_ACTIVE) throw new CarryTheFlameLiveError('Only the current active stage can resume.', 'CARRY_FLAME_STAGE_NOT_ACTIVE', 409);
            if (state.paused_at_ms === null) return { already_resumed: true };
            const timestamp = Number(nowMs()), pauseDuration = Math.max(0, timestamp - Number(state.paused_at_ms));
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET paused_at_ms = NULL,
                accumulated_pause_ms = accumulated_pause_ms + ?, updated_at_ms = ? WHERE round_id = ?`, [pauseDuration, timestamp, round.id]);
            for (const runtime of runtimeTeams.values()) if (runtime.round.id === round.id) runtime.lastTickMs = timestamp;
            activeRounds.set(Number(round.id), { ...round, status: 'active' });
            return { resumed: true };
        });
    }

    async function resetCampfire(round, campfireId) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const id = positiveInteger(campfireId), state = await ensureRoundState(round);
            if (!id || state.phase !== PHASE_ACTIVE) throw new CarryTheFlameLiveError('An active Campfire stage is required.', 'CARRY_FLAME_RESET_INVALID', 409);
            const row = await teamRow(round.id, state.stage_number, id);
            if (!row || row.completed_at_ms !== null) throw new CarryTheFlameLiveError('That Campfire cannot be reset.', 'CARRY_FLAME_RESET_UNAVAILABLE', 409);
            const runtime = await hydrateRuntime(round, state, id);
            if (!runtime) throw new CarryTheFlameLiveError('That Campfire world is unavailable.', 'CARRY_FLAME_RESET_UNAVAILABLE', 409);
            if (runtime.stage.mode === 'shared-unity') {
                const retries = Number(runtime.state.retry_count || 0) + 1;
                const resetTeams = runtime.stage.teams.map(team => ({
                    ...team,
                    assignments: runtime.state.keepers
                        .filter(keeper => Number(keeper.campfire_id) === Number(team.campfire_id))
                        .map(keeper => ({
                            assignment_id: keeper.assignment_id,
                            youth_id: keeper.youth_id,
                            slot_number: keeper.slot_number,
                            ...(runtime.state.identities?.[String(keeper.assignment_id)] || {})
                        }))
                }));
                runtime.state = Physics.createSharedInitialState(runtime.stage, resetTeams);
                runtime.state.retry_count = retries;
                for (const objective of runtime.state.objectives) objective.retry_count = retries;
                runtime.completedPersisted = false;
                runtime.persistedCampfires.clear();
                await persistRuntime(runtime, true);
                return { reset: true, campfire_id: id, shared_world: true };
            }
            {
                const teamStage = runtime.stage.teams.find(team => Number(team.campfire_id) === id);
                const objective = Physics.sharedObjective(runtime.state, id);
                const flame = Physics.sharedFlame(runtime.state, id);
                if (!teamStage || !objective || !flame) throw new CarryTheFlameLiveError('That Campfire world is unavailable.', 'CARRY_FLAME_RESET_UNAVAILABLE', 409);
                runtime.state.keepers.filter(keeper => Number(keeper.campfire_id) === id).forEach((keeper, index) => {
                    const spawn = teamStage.spawns[index];
                    keeper.x = spawn.x; keeper.y = spawn.y; keeper.safe_x = spawn.x; keeper.safe_y = spawn.y;
                    keeper.vx = 0; keeper.vy = 0; keeper.grounded = true; keeper.support_assignment_id = null;
                    keeper.respawning_until_ms = null;
                    const controls = runtime.state.inputs[String(keeper.assignment_id)];
                    if (controls) { controls.left = false; controls.right = false; controls.jump_buffered = false; }
                });
                flame.bearer_assignment_id = null;
                flame.delivered = false;
                flame.x = teamStage.flameSpawn.x; flame.y = teamStage.flameSpawn.y;
                flame.checkpoint_x = teamStage.flameCheckpoint.x; flame.checkpoint_y = teamStage.flameCheckpoint.y;
                objective.completed = false; objective.beacon_lit = false; objective.helper_unlocked = false;
                objective.completed_at_ms = null; objective.completion_elapsed_ms = null; objective.delivered_flames = 0;
                objective.retry_count += 1;
                runtime.state.retry_count += 1;
                runtime.state.completed = false; runtime.state.completed_at_ms = null;
                runtime.state.message = `${objective.name} is ready to try again together.`;
                await persistRuntime(runtime, true);
                return { reset: true, campfire_id: id };
            }
        });
    }

    async function currentStageIsAuthoritativelyComplete(round, roundState) {
        const rows = await all(database, `SELECT completed_at_ms, state_json
            FROM campfire_challenge_carry_flame_teams
            WHERE round_id = ? AND stage_number = ?`,
        [round.id, roundState.stage_number]);

        if (
            !rows.length ||
            rows.some(row => row.completed_at_ms === null)
        ) {
            return false;
        }

        const states = rows.map(parseState);

        if (
            states.some(
                state => state.mode === 'shared-unity'
            )
        ) {
            return states.every(
                sharedUnityIsAuthoritativelyComplete
            );
        }

        return true;
    }

    async function retryStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);

            const roundState =
                await ensureRoundState(round);

            const expired =
                timing(roundState).remainingMs <= 0;

            const completed =
                await currentStageIsAuthoritativelyComplete(
                    round,
                    roundState
                );

            if (
                roundState.phase !== PHASE_RESOLVED ||
                !expired ||
                completed
            ) {
                throw new CarryTheFlameLiveError(
                    'Only an incomplete timed-out stage can be retried.',
                    'CARRY_FLAME_RETRY_UNAVAILABLE',
                    409
                );
            }

            const teams =
                await participatingTeams(round);

            if (!teams.length) {
                throw new CarryTheFlameLiveError(
                    'Carry the Flame requires participating Campfires.',
                    'CARRY_FLAME_TEAMS_REQUIRED',
                    409
                );
            }

            const configuredTeams = [];

            for (const team of teams) {
                const assignments = (
                    await assignmentsForCampfire(
                        round.id,
                        team.campfire_id
                    )
                ).map(identityAssignment);

                if (
                    assignments.length < 3 ||
                    assignments.length > 5
                ) {
                    throw new CarryTheFlameLiveError(
                        `${team.name || 'Each Campfire'} needs 3–5 active controllers.`,
                        'CARRY_FLAME_CONTROLLER_RANGE',
                        409
                    );
                }

                configuredTeams.push({
                    ...team,
                    playerCount: assignments.length,
                    assignments
                });
            }

            const stageNumber =
                Number(roundState.stage_number);

            const currentRows = await all(
                database,
                `SELECT campfire_id, retry_count
                 FROM campfire_challenge_carry_flame_teams
                 WHERE round_id = ? AND stage_number = ?`,
                [round.id, stageNumber]
            );

            if (!currentRows.length) {
                throw new CarryTheFlameLiveError(
                    'The timed-out stage state is unavailable.',
                    'CARRY_FLAME_RETRY_UNAVAILABLE',
                    409
                );
            }

            const retryCount =
                Math.max(
                    0,
                    ...currentRows.map(
                        row => Number(row.retry_count || 0)
                    )
                ) + 1;

            const variant = await selectStageVariant(round.id, stageNumber);
            const stage =
                CarryTheFlame.getSharedStage(
                    stageNumber,
                    configuredTeams,
                    variant.id
                );

            const freshState =
                Physics.createSharedInitialState(
                    stage,
                    configuredTeams
                );

            freshState.retry_count = retryCount;

            for (
                const objective
                of freshState.objectives || []
            ) {
                objective.retry_count = retryCount;
            }

            const timestamp = Number(nowMs());
            const serialized =
                JSON.stringify(freshState);

            const retryPaused =
                round.status === 'paused';

            await exec(database, 'BEGIN IMMEDIATE');

            try {
                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_teams
                     SET state_json = ?,
                         retry_count = ?,
                         completed_at_ms = NULL,
                         elapsed_ms = NULL,
                         stage_score = 0,
                         updated_at_ms = ?
                     WHERE round_id = ?
                       AND stage_number = ?`,
                    [
                        serialized,
                        retryCount,
                        timestamp,
                        round.id,
                        stageNumber
                    ]
                );

                /*
                 * Current incomplete attempt is discarded.
                 * Earlier successfully completed stages stay intact.
                 */
                await run(
                    database,
                    `DELETE FROM campfire_challenge_carry_flame_stage_records
                     WHERE round_id = ?
                       AND stage_number = ?`,
                    [
                        round.id,
                        stageNumber
                    ]
                );

                await run(
                    database,
                    `DELETE FROM campfire_challenge_carry_flame_contributions
                     WHERE round_id = ?
                       AND stage_number = ?`,
                    [
                        round.id,
                        stageNumber
                    ]
                );

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET phase = 'active',
                         stage_started_at_ms = ?,
                         paused_at_ms = ?,
                         accumulated_pause_ms = 0,
                         stage_resolved_at_ms = NULL,
                         updated_at_ms = ?
                     WHERE round_id = ?
                       AND phase = 'resolved'`,
                    [
                        timestamp,
                        retryPaused ? timestamp : null,
                        timestamp,
                        round.id
                    ]
                );

                await exec(database, 'COMMIT');
            } catch (error) {
                try {
                    await exec(database, 'ROLLBACK');
                } catch {}

                throw error;
            }

            sharedRuntimes.delete(
                worldKey(round.id, stageNumber)
            );

            for (
                const key
                of [...runtimeTeams.keys()]
            ) {
                if (
                    key.startsWith(
                        `${round.id}:${stageNumber}:`
                    )
                ) {
                    runtimeTeams.delete(key);
                }
            }

            const runtime = {
                round,
                stage,
                state: freshState,
                lastTickMs: timestamp,
                accumulatorMs: 0,
                lastPersistedAtMs: timestamp,
                completedPersisted: false,
                persistedCampfires: new Set()
            };

            sharedRuntimes.set(
                worldKey(round.id, stageNumber),
                runtime
            );

            for (const team of configuredTeams) {
                runtimeTeams.set(
                    teamKey(
                        round.id,
                        stageNumber,
                        team.campfire_id
                    ),
                    runtime
                );
            }

            if (retryPaused) {
                activeRounds.delete(
                    Number(round.id)
                );
            } else {
                activeRounds.set(
                    Number(round.id),
                    round
                );
            }

            return {
                retried: true,
                stage_number: stageNumber,
                phase: PHASE_ACTIVE,
                retry_count: retryCount,
                paused: retryPaused,
                deadline_at_ms:
                    timestamp +
                    CarryTheFlame.STAGE_DURATION_MS
            };
        });
    }

    async function nextStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const state = await resolveRoundIfNeeded(round, await ensureRoundState(round));
            const completed =
                await currentStageIsAuthoritativelyComplete(
                    round,
                    state
                );

            if (
                state.phase !== PHASE_RESOLVED ||
                Number(state.stage_number) >= 10 ||
                !completed
            ) {
                throw new CarryTheFlameLiveError(
                    'Complete the current stage objective before proceeding.',
                    'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE',
                    409
                );
            }
            const next = Number(state.stage_number) + 1, timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET stage_number = ?, phase = 'prepared', stage_started_at_ms = NULL,
                paused_at_ms = NULL, accumulated_pause_ms = 0, stage_resolved_at_ms = NULL, updated_at_ms = ? WHERE round_id = ?`, [next, timestamp, round.id]);
            activeRounds.delete(Number(round.id));
            sharedRuntimes.delete(worldKey(round.id, Number(state.stage_number)));
            for (const key of [...runtimeTeams.keys()]) if (key.startsWith(`${round.id}:${state.stage_number}:`)) runtimeTeams.delete(key);
            return { stage_number: next, phase: PHASE_PREPARED };
        });
    }

    async function completeMission(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const state = await resolveRoundIfNeeded(round, await ensureRoundState(round));
            const counts = await get(database, `SELECT COUNT(*) AS total,
                SUM(CASE WHEN completed_at_ms IS NOT NULL THEN 1 ELSE 0 END) AS completed
                FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = 10`, [round.id]);
            if (Number(state.stage_number) !== 10 || state.phase !== PHASE_RESOLVED ||
                !Number(counts && counts.total || 0) || Number(counts.completed || 0) !== Number(counts.total)) {
                throw new CarryTheFlameLiveError('Complete all ten stages before completing the mission.', 'CARRY_FLAME_COMPLETE_UNAVAILABLE', 409);
            }
            const timestamp = Number(nowMs());
            const assignments = await all(database, `SELECT id, youth_id, campfire_id
                FROM campfire_challenge_controller_assignments WHERE round_id = ? AND released_at IS NULL ORDER BY id`, [round.id]);
            const totals = await get(database, `SELECT COALESCE(SUM(elapsed_ms), 0) AS elapsed_ms
                FROM campfire_challenge_carry_flame_stage_records WHERE round_id = ? AND scope = 'shared'`, [round.id]);
            const completedStages = await get(database, `SELECT COUNT(*) AS count
                FROM campfire_challenge_carry_flame_stage_records WHERE round_id = ? AND scope = 'shared'`, [round.id]);
            if (Number(completedStages && completedStages.count || 0) !== 10) {
                throw new CarryTheFlameLiveError('Complete every stage objective before completing the mission.', 'CARRY_FLAME_COMPLETE_UNAVAILABLE', 409);
            }
            const campfireIds = [...new Set(assignments.map(item => Number(item.campfire_id)))];
            const highlights = await getMissionHighlights(round.id);
            await exec(database, 'BEGIN IMMEDIATE');
            try {
                await run(database, `INSERT INTO campfire_challenge_carry_flame_mission_completions
                    (round_id, total_active_elapsed_ms, participant_count, participating_campfires_json,
                     cooperation_summary_json, completed_at_ms) VALUES (?, ?, ?, ?, ?, ?)`, [
                    round.id, Number(totals && totals.elapsed_ms || 0), assignments.length,
                    JSON.stringify(campfireIds), JSON.stringify(highlights), timestamp
                ]);
                for (const assignment of assignments) {
                    await run(database, `INSERT INTO campfire_challenge_carry_flame_completion_participants
                        (round_id, assignment_id, youth_id, campfire_id, completed_at_ms) VALUES (?, ?, ?, ?, ?)`, [
                        round.id, assignment.id, assignment.youth_id, assignment.campfire_id, timestamp
                    ]);
                    await run(database, `INSERT INTO campfire_game_member_badges
                        (youth_id, badge_key, first_completed_at_ms, latest_completed_at_ms, completion_count,
                         best_elapsed_ms, best_highlights_json) VALUES (?, 'carry-the-flame', ?, ?, 1, ?, ?)
                        ON CONFLICT(youth_id, badge_key) DO UPDATE SET
                          latest_completed_at_ms = excluded.latest_completed_at_ms,
                          completion_count = campfire_game_member_badges.completion_count + 1,
                          best_elapsed_ms = MIN(campfire_game_member_badges.best_elapsed_ms, excluded.best_elapsed_ms),
                          best_highlights_json = CASE WHEN excluded.best_elapsed_ms < campfire_game_member_badges.best_elapsed_ms
                            THEN excluded.best_highlights_json ELSE campfire_game_member_badges.best_highlights_json END`, [
                        assignment.youth_id, timestamp, timestamp, Number(totals && totals.elapsed_ms || 0), JSON.stringify(highlights)
                    ]);
                }
                await run(database, `UPDATE campfire_challenge_carry_flame_rounds
                    SET phase = 'mission-complete', updated_at_ms = ? WHERE round_id = ?`, [timestamp, round.id]);
                await exec(database, 'COMMIT');
            } catch (error) {
                try { await exec(database, 'ROLLBACK'); } catch {}
                throw error;
            }
            return { complete: true, badge_key: 'carry-the-flame', participant_count: assignments.length };
        });
    }

    async function markDisconnected(round, actor) {
        return serialize(async () => {
            if (!round || round.game_key !== CarryTheFlame.MISSION_GAME_KEY || round.status !== 'active') return { marked: false };
            const youthId = positiveInteger(actor && actor.youthId);
            if (!youthId) return { marked: false };
            const assignment = await get(database, `SELECT * FROM campfire_challenge_controller_assignments
                WHERE round_id = ? AND youth_id = ? AND released_at IS NULL`, [round.id, youthId]);
            if (!assignment) return { marked: false };
            const roundState = await ensureRoundState(round);
            const runtime = await hydrateRuntime(round, roundState, assignment.campfire_id);
            if (!runtime || runtime.completedPersisted) return { marked: false };
            const keeper = runtime.state.keepers.find(item => Number(item.assignment_id) === Number(assignment.id));
            if (!keeper) return { marked: false };
            keeper.disconnected_at_ms = Number(nowMs());
            keeper.vx = 0; keeper.vy = 0;
            const controls = runtime.state.inputs[String(keeper.assignment_id)];
            if (controls) { controls.left = false; controls.right = false; controls.jump_buffered = false; }
            await persistRuntime(runtime, true);
            return { marked: true, grace_expires_at_ms: keeper.disconnected_at_ms + CarryTheFlame.RECONNECT_GRACE_MS };
        });
    }

    async function getResults(roundId) {
        const rows = await all(database, `SELECT t.campfire_id, g.name, SUM(t.stage_score) AS total_score,
            SUM(t.retry_count) AS total_retries, SUM(COALESCE(t.elapsed_ms, 0)) AS total_elapsed_ms,
            SUM(CASE WHEN t.completed_at_ms IS NOT NULL THEN 1 ELSE 0 END) AS stages_completed
            FROM campfire_challenge_carry_flame_teams t JOIN small_groups g ON g.id = t.campfire_id
            WHERE t.round_id = ? AND t.stage_number BETWEEN 1 AND 5 GROUP BY t.campfire_id, g.name`, [roundId]);
        return CarryTheFlame.rankResults(rows);
    }

    async function getContributionSummary(roundId, stageNumber, identityMetadata = {}) {
        const rows = await all(database, `SELECT assignment_id, youth_id, campfire_id,
            SUM(CASE WHEN event_type = 'flame_handoff' THEN 1 ELSE 0 END) AS flame_handoffs,
            SUM(CASE WHEN event_type = 'stack_assist' THEN 1 ELSE 0 END) AS stack_assists,
            SUM(CASE WHEN event_type IN ('stack_assist', 'platform_assist', 'rescue_assist', 'plate_assist', 'gate_assist', 'bridge_assist', 'path_opener') THEN 1 ELSE 0 END) AS objective_assists,
            SUM(CASE WHEN event_type = 'cross_campfire_assist' THEN 1 ELSE 0 END) AS cross_campfire_assists,
            SUM(CASE WHEN event_type = 'beacon_delivery' THEN 1 ELSE 0 END) AS beacon_contributions,
            SUM(CASE WHEN event_type != 'cross_campfire_assist' THEN 1 ELSE 0 END) AS total_meaningful_contributions
            FROM campfire_challenge_carry_flame_contributions
            WHERE round_id = ? AND stage_number = ?
            GROUP BY assignment_id, youth_id, campfire_id ORDER BY assignment_id`, [roundId, stageNumber]);
        return rows.map(row => ({
            assignment_id: Number(row.assignment_id),
            youth_id: Number(row.youth_id),
            campfire_id: Number(row.campfire_id),
            keeper_number: Number(identityMetadata[String(row.assignment_id)]?.keeper_number || 0),
            name: identityMetadata[String(row.assignment_id)]?.name || 'Keeper',
            flame_handoffs: Number(row.flame_handoffs || 0),
            stack_assists: Number(row.stack_assists || 0),
            objective_assists: Number(row.objective_assists || 0),
            cross_campfire_assists: Number(row.cross_campfire_assists || 0),
            beacon_contributions: Number(row.beacon_contributions || 0),
            total_meaningful_contributions: Number(row.total_meaningful_contributions || 0)
        }));
    }

    async function getMissionHighlights(roundId, identityMetadata = {}) {
        const rows = await all(database, `SELECT assignment_id, youth_id, campfire_id, event_type, COUNT(*) AS contribution_count
            FROM campfire_challenge_carry_flame_contributions WHERE round_id = ?
            GROUP BY assignment_id, youth_id, campfire_id, event_type ORDER BY assignment_id, event_type`, [roundId]);
        const byAssignment = new Map();
        for (const row of rows) {
            const id = Number(row.assignment_id);
            if (!byAssignment.has(id)) byAssignment.set(id, {
                assignment_id: id, youth_id: Number(row.youth_id), campfire_id: Number(row.campfire_id), events: {}
            });
            byAssignment.get(id).events[row.event_type] = Number(row.contribution_count || 0);
        }
        const categories = [
            { key: 'helping-hand', label: 'Helping Hand', count: events => (events.rescue_assist || 0) + (events.plate_assist || 0) },
            { key: 'flame-handoffs', label: 'Most Flame Handoffs', count: events => events.flame_handoff || 0 },
            { key: 'strong-foundation', label: 'Strong Foundation', count: events => events.stack_assist || 0 },
            { key: 'path-opener', label: 'Path Opener', count: events => (events.path_opener || 0) + (events.gate_assist || 0) + (events.bridge_assist || 0) },
            { key: 'cross-campfire-helper', label: 'Cross-Campfire Helper', count: events => events.cross_campfire_assist || 0 },
            { key: 'beacon-bearer', label: 'Beacon Bearer', count: events => events.beacon_delivery || 0 }
        ];
        const highlights = [];
        for (const category of categories) {
            const ranked = [...byAssignment.values()].map(item => ({ ...item, count: category.count(item.events) }))
                .filter(item => item.count > 0)
                .sort((left, right) => (right.count - left.count) || (left.assignment_id - right.assignment_id));
            if (!ranked.length) continue;
            const selected = ranked[0];
            highlights.push({
                key: category.key, label: category.label, count: selected.count,
                assignment_id: selected.assignment_id, youth_id: selected.youth_id, campfire_id: selected.campfire_id,
                keeper_number: Number(identityMetadata[String(selected.assignment_id)]?.keeper_number || 0),
                name: identityMetadata[String(selected.assignment_id)]?.name || 'Keeper'
            });
        }
        return highlights;
    }

    async function getMemberBadges(youthId) {
        const id = positiveInteger(youthId);
        if (!id) return [];
        return all(database, `SELECT b.badge_key, d.game_key, d.title, d.description,
            b.first_completed_at_ms, b.latest_completed_at_ms, b.completion_count,
            b.best_elapsed_ms, b.best_highlights_json
            FROM campfire_game_member_badges b
            JOIN campfire_game_badge_definitions d ON d.badge_key = b.badge_key
            WHERE b.youth_id = ? ORDER BY b.first_completed_at_ms, b.badge_key`, [id]);
    }

    async function getPublicState(round, snapshotTeams = [], snapshotControllers = []) {
        if (!round || round.game_key !== CarryTheFlame.MISSION_GAME_KEY) return null;
        return serialize(async () => {
            let roundState = await ensureRoundState(round);
            if (roundState.phase === PHASE_ACTIVE) {
                /*
                 * The 20 Hz tickActive loop is the sole physics driver.
                 * Snapshot generation must never advance physics a second time.
                 */
                activeRounds.set(Number(round.id), round);
            }
            if (roundState.phase === PHASE_PREPARED && (snapshotTeams || []).length &&
                (snapshotTeams || []).every(team => Number(team.controller_count || 0) >= 3 && Number(team.controller_count || 0) <= 5)) {
                const preparedRows = await get(database, `SELECT COUNT(*) AS count
                    FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = ?`,
                [round.id, roundState.stage_number]);
                if (Number(preparedRows?.count || 0) === 0) await initializeStageTeams(round, roundState);
            }
            const rows = await all(database, `SELECT * FROM campfire_challenge_carry_flame_teams
                WHERE round_id = ? AND stage_number = ? ORDER BY campfire_id`, [round.id, roundState.stage_number]);
            const byCampfire = new Map(rows.map(row => [Number(row.campfire_id), row]));
            const teams = [];
            let sharedPublicState = null;
            let sharedStage = null;
            for (const team of (Array.isArray(snapshotTeams) ? snapshotTeams : [])) {
                const row = byCampfire.get(Number(team.campfire_id));
                let publicState = null;
                let stage = null;
                if (row) {
                    const runtime = await hydrateRuntime(round, roundState, team.campfire_id);
                    stage = runtime.stage;
                    if (runtime.state.shared_world) {
                        if (!sharedPublicState) {
                            sharedPublicState = Physics.cloneState(runtime.state);
                            sharedStage = stage;
                            for (const keeper of sharedPublicState.keepers) {
                                keeper.last_command_sequence = sequenceByAssignment.get(sequenceKey(round.id, roundState.stage_number, keeper.assignment_id)) || 0;
                                keeper.pass_eligible_assignment_id = Physics.eligibleSharedPassRecipient(stage, sharedPublicState, keeper.assignment_id)?.assignment_id || null;
                            }
                            delete sharedPublicState.inputs;
                            delete sharedPublicState.assist_contexts;
                        }
                        const objective = Physics.sharedObjective(sharedPublicState, team.campfire_id);
                        const flame = Physics.sharedFlame(sharedPublicState, team.campfire_id);
                        publicState = {
                            version: 5,
                            shared_world: true,
                            keepers: sharedPublicState.keepers.filter(keeper => Number(keeper.campfire_id) === Number(team.campfire_id)),
                            flame,
                            beacon_lit: Boolean(objective?.beacon_lit),
                            completed: Boolean(objective?.completed),
                            message: sharedPublicState.message
                        };
                    } else {
                        publicState = Physics.cloneState(runtime.state);
                        for (const keeper of publicState.keepers) {
                            keeper.last_command_sequence = sequenceByAssignment.get(sequenceKey(round.id, roundState.stage_number, keeper.assignment_id)) || 0;
                            keeper.pass_eligible_assignment_id = Physics.eligiblePassRecipient(stage, publicState, keeper.assignment_id)?.assignment_id || null;
                        }
                        delete publicState.inputs;
                    }
                }
                const objective = sharedPublicState && Physics.sharedObjective(sharedPublicState, team.campfire_id);
                const sharedTeam = sharedStage && sharedStage.teams.find(item => Number(item.campfire_id) === Number(team.campfire_id));
                teams.push({
                    campfire_id: Number(team.campfire_id), name: team.name || 'Campfire', challenge_score: Number(team.score || 0),
                    ready: Number(team.controller_count || 0) >= 3 && Number(team.controller_count || 0) <= 5,
                    controller_count: Number(team.controller_count || 0), retry_count: Number(row && row.retry_count || 0),
                    completed: Boolean(row && row.completed_at_ms !== null), completed_at_ms: row && row.completed_at_ms !== null ? Number(row.completed_at_ms) : null,
                    completion_elapsed_ms: row && row.elapsed_ms !== null ? Number(row.elapsed_ms) : null,
                    helper_unlocked: Boolean(objective?.helper_unlocked),
                    theme: sharedTeam?.theme || null,
                    stage_score: Number(row?.stage_score || 0), state: publicState,
                    stage: sharedTeam || stage || (Number(team.controller_count) >= 3 && Number(team.controller_count) <= 5 ? CarryTheFlame.getStage(roundState.stage_number, Number(team.controller_count)) : null)
                });
            }
            const currentTiming = timing(roundState);
            const identityMetadata = {};
            for (const controller of (Array.isArray(snapshotControllers) ? snapshotControllers : [])) {
                const name = String(controller.name || '').trim() || `Keeper ${Number(controller.slot_number || 0)}`;
                identityMetadata[String(controller.id)] = {
                    keeper_number: Number(controller.slot_number || 0),
                    name
                };
            }
            if (sharedPublicState) delete sharedPublicState.identities;
            const contributions = [PHASE_RESOLVED, PHASE_COMPLETE].includes(roundState.phase)
                ? await getContributionSummary(round.id, Number(roundState.stage_number), identityMetadata)
                : [];
            const showRecords = [PHASE_RESOLVED, PHASE_COMPLETE].includes(roundState.phase);
            const records = showRecords ? await all(database, `SELECT stage_number, scope, campfire_id, elapsed_ms,
                participant_count, participating_campfires_json, completed_at_ms
                FROM campfire_challenge_carry_flame_stage_records WHERE round_id = ? ORDER BY stage_number, scope, campfire_id`, [round.id]) : [];
            const journeyStageRecords = showRecords ? await all(database, `SELECT r.stage_number, r.elapsed_ms, r.participant_count,
                r.participating_campfires_json, r.completed_at_ms
                FROM campfire_challenge_carry_flame_stage_records r
                WHERE r.scope = 'shared' AND r.elapsed_ms = (
                    SELECT MIN(best.elapsed_ms) FROM campfire_challenge_carry_flame_stage_records best
                    WHERE best.scope = 'shared' AND best.stage_number = r.stage_number
                ) ORDER BY r.stage_number, r.completed_at_ms`) : [];
            const journeyMissionRecords = showRecords ? await all(database, `SELECT total_active_elapsed_ms AS elapsed_ms,
                participant_count, participating_campfires_json, completed_at_ms
                FROM campfire_challenge_carry_flame_mission_completions
                WHERE total_active_elapsed_ms = (SELECT MIN(total_active_elapsed_ms)
                    FROM campfire_challenge_carry_flame_mission_completions)
                ORDER BY completed_at_ms`) : [];
            const completionRow = roundState.phase === PHASE_COMPLETE
                ? await get(database, `SELECT total_active_elapsed_ms, participant_count, participating_campfires_json,
                    cooperation_summary_json, completed_at_ms
                    FROM campfire_challenge_carry_flame_mission_completions WHERE round_id = ?`, [round.id])
                : null;
            const badgeAwards = roundState.phase === PHASE_COMPLETE
                ? await all(database, `SELECT b.youth_id, b.badge_key, b.first_completed_at_ms,
                    b.latest_completed_at_ms, b.completion_count, b.best_elapsed_ms
                    FROM campfire_game_member_badges b
                    JOIN campfire_challenge_carry_flame_completion_participants p ON p.youth_id = b.youth_id
                    WHERE p.round_id = ? AND b.badge_key = 'carry-the-flame' ORDER BY b.youth_id`, [round.id])
                : [];
            const completedSharedStages = records.filter(record => record.scope === 'shared').length;
            const competitiveResults = Number(roundState.stage_number) >= 5 &&
                (Number(roundState.stage_number) > 5 || [PHASE_RESOLVED, PHASE_COMPLETE].includes(roundState.phase))
                ? await getResults(round.id)
                : [];
            const unityObjective = sharedPublicState && sharedPublicState.mode === 'shared-unity' ? sharedPublicState.objectives[0] : null;
            const currentStageComplete = Boolean(
                teams.length > 0 &&
                teams.every(team => team.completed) &&
                (
                    !sharedPublicState ||
                    sharedPublicState.mode !== 'shared-unity' ||
                    sharedUnityIsAuthoritativelyComplete(
                        sharedPublicState
                    )
                )
            );
            const currentStageTimedOut = Boolean(
                roundState.phase === PHASE_RESOLVED &&
                currentTiming.remainingMs <= 0 &&
                !currentStageComplete
            );
            const litCount = unityObjective
                ? (unityObjective.completed ? teams.length : 0)
                : teams.filter(team => team.completed || team.helper_unlocked).length;
            const identityVersion = identityVersionForControllers(snapshotControllers);
            return Object.freeze({
                mission_id: CarryTheFlame.MISSION_ID, game_key: CarryTheFlame.MISSION_GAME_KEY,
                title: CarryTheFlame.title, declaration: CarryTheFlame.canonicalDeclaration,
                phase: roundState.phase, ready: roundState.phase === PHASE_PREPARED,
                stage_number: Number(roundState.stage_number), stage_total: 10,
                stage: sharedStage || CarryTheFlame.STAGES[Number(roundState.stage_number) - 1],
                mission_phase: Number(roundState.stage_number) <= 5 ? 'campfire-trials' : 'one-fire',
                transition: Number(roundState.stage_number) === 6
                    ? { title: 'THE MISSION HAS CHANGED', message: 'You came this far as separate Campfires. From here, no Campfire can finish alone. Every Campfire carries the Flame together.' }
                    : null,
                roles: CarryTheFlame.ROLES,
                variant_id: sharedStage?.variant_id || null,
                variant_seed: sharedStage?.variant_seed || null,
                round_identity: `${round.id}:${roundState.stage_number}:${sharedStage?.variant_id || 'pending'}`,
                dependency_cycle: sharedStage?.dependency_cycle || [],
                shared_world: Boolean(sharedPublicState),
                world: sharedPublicState ? { stage: sharedStage, state: sharedPublicState } : null,
                identity_version: identityVersion,
                world_version: `${round.id}:${roundState.stage_number}:${roundState.stage_started_at_ms || 'prepared'}`,
                participant_count: sharedPublicState?.keepers?.length || teams.reduce((sum, team) => sum + team.controller_count, 0),
                campfires_lit: litCount,
                campfires_total: teams.length,
                overall_stage_elapsed_ms: sharedPublicState?.completed ? currentTiming.elapsedMs : null,
                flames_delivered: Number(unityObjective?.delivered_flames || 0),
                flames_required: Number(unityObjective?.required_flames || 0),
                formation: CarryTheFlame.STAGES[Number(roundState.stage_number) - 1]?.formation || null,
                timer: {
                    duration_ms: CarryTheFlame.STAGE_DURATION_MS, elapsed_ms: currentTiming.elapsedMs, remaining_ms: currentTiming.remainingMs,
                    started_at_ms: roundState.stage_started_at_ms === null ? null : Number(roundState.stage_started_at_ms),
                    paused: roundState.paused_at_ms !== null, expired: currentTiming.remainingMs <= 0,
                    label: roundState.phase === PHASE_PREPARED ? 'READY' : null
                },
                teams, all_campfires_completed: currentStageComplete,
                can_start_stage: roundState.phase === PHASE_PREPARED,
                can_retry_stage: currentStageTimedOut,
                can_next_stage:
                    roundState.phase === PHASE_RESOLVED &&
                    currentStageComplete &&
                    Number(roundState.stage_number) < 10,
                can_complete_round:
                    roundState.phase === PHASE_RESOLVED &&
                    currentStageComplete &&
                    Number(roundState.stage_number) === 10 &&
                    completedSharedStages === 10,
                resolution_reason:
                    roundState.phase === PHASE_RESOLVED
                        ? (
                            currentStageComplete
                                ? 'completed'
                                : currentStageTimedOut
                                    ? 'timeout'
                                    : null
                        )
                        : roundState.phase === PHASE_COMPLETE
                            ? 'completed'
                            : null,
                reconnect_grace_ms: CarryTheFlame.RECONNECT_GRACE_MS,
                simulation_hz: CarryTheFlame.SIMULATION_HZ,
                results: competitiveResults, competitive_leaderboard_frozen: Number(roundState.stage_number) >= 6,
                contributions, records,
                campfire_board: { stages: journeyStageRecords, missions: journeyMissionRecords },
                mission_completion: completionRow ? {
                    ...completionRow,
                    participating_campfires: JSON.parse(completionRow.participating_campfires_json || '[]'),
                    cooperation_highlights: JSON.parse(completionRow.cooperation_summary_json || '[]').map(item => ({
                        ...item,
                        keeper_number: Number(identityMetadata[String(item.assignment_id)]?.keeper_number || item.keeper_number || 0),
                        name: identityMetadata[String(item.assignment_id)]?.name || item.name || 'Keeper'
                    }))
                } : null,
                outcome: sharedPublicState?.completed
                    ? (sharedPublicState.mode === 'shared-unity' ? 'all-flames-delivered' : 'all-campfires-lit')
                    : null,
                badge_eligible: roundState.phase === PHASE_COMPLETE,
                badge_awards: badgeAwards,
                generated_at_ms: Number(nowMs())
            });
        });
    }

    return Object.freeze({
        getPublicState, startStage, input, realtimeInput, passFlame, roleAction, tickActive,
        pauseStage, resumeStage, resetCampfire, retryStage, nextStage, completeMission,
        markDisconnected, getResults, getMemberBadges
    });
}

module.exports = Object.freeze({
    SCHEMA_SQL, PHASE_PREPARED, PHASE_ACTIVE, PHASE_RESOLVED, PHASE_COMPLETE,
    CHECKPOINT_PERSIST_MS, CarryTheFlameLiveError, migrateCarryTheFlameToFiveStages,
    migrateCarryTheFlameToTenStages, chooseEligibleVariant, ensureCarryTheFlameSchema,
    createCarryTheFlameLiveService
});
