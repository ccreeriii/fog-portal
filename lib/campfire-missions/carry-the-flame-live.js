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
    stage_number INTEGER NOT NULL DEFAULT 1 CHECK (stage_number BETWEEN 1 AND 3),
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
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 3),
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
CREATE INDEX IF NOT EXISTS idx_carry_flame_teams_round_stage
ON campfire_challenge_carry_flame_teams (round_id, stage_number, completed_at_ms);
CREATE INDEX IF NOT EXISTS idx_carry_flame_commands_assignment
ON campfire_challenge_carry_flame_commands (round_id, stage_number, assignment_id, command_sequence DESC);
CREATE INDEX IF NOT EXISTS idx_carry_flame_contributions_round_stage
ON campfire_challenge_carry_flame_contributions (round_id, stage_number, event_type);
CREATE INDEX IF NOT EXISTS idx_carry_flame_contributions_assignment
ON campfire_challenge_carry_flame_contributions (assignment_id, youth_id, event_type);
`;

async function ensureCarryTheFlameSchema(database) {
    if (!database || typeof database.exec !== 'function') throw new TypeError('A SQLite database is required.');
    await exec(database, SCHEMA_SQL);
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

function normalizeCommand(input) {
    const commandId = typeof input.command_id === 'string' ? input.command_id.trim() : '';
    const commandSequence = positiveInteger(input.command_sequence);
    if (commandId.length < 8 || commandId.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(commandId) || !commandSequence) {
        throw new CarryTheFlameLiveError('A valid command ID and increasing sequence are required.', 'CARRY_FLAME_COMMAND_INVALID');
    }
    return { commandId, commandSequence };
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
        if (Number(roundState.stage_number) === 1) {
            const configuredTeams = [];
            for (const team of teams) {
                const assignments = (await assignmentsForCampfire(round.id, team.campfire_id)).map(identityAssignment);
                if (assignments.length < 3 || assignments.length > 5) throw new CarryTheFlameLiveError(`${team.name || 'Each Campfire'} needs 3–5 active controllers.`, 'CARRY_FLAME_CONTROLLER_RANGE', 409);
                configuredTeams.push({ ...team, playerCount: assignments.length, assignments });
            }
            const stage = CarryTheFlame.getSharedStage(1, configuredTeams);
            const state = Physics.createSharedInitialState(stage, configuredTeams);
            const runtime = {
                round,
                stage,
                state,
                lastTickMs: timestamp,
                accumulatorMs: 0,
                lastPersistedAtMs: timestamp,
                completedPersisted: false,
                persistedCampfires: new Set()
            };
            sharedRuntimes.set(worldKey(round.id, 1), runtime);
            for (const team of configuredTeams) {
                await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_teams
                    (round_id, stage_number, campfire_id, state_json, retry_count, stage_score, updated_at_ms)
                    VALUES (?, 1, ?, ?, 0, 0, ?)`, [round.id, team.campfire_id, JSON.stringify(state), timestamp]);
                runtimeTeams.set(teamKey(round.id, 1, team.campfire_id), runtime);
            }
            return teams;
        }
        for (const team of teams) {
            const assignments = await assignmentsForCampfire(round.id, team.campfire_id);
            if (assignments.length < 3 || assignments.length > 5) throw new CarryTheFlameLiveError(`${team.name || 'Each Campfire'} needs 3–5 active controllers.`, 'CARRY_FLAME_CONTROLLER_RANGE', 409);
            const stage = CarryTheFlame.getStage(roundState.stage_number, assignments.length);
            const state = Physics.createInitialState(stage, assignments);
            await run(database, `INSERT OR IGNORE INTO campfire_challenge_carry_flame_teams
                (round_id, stage_number, campfire_id, state_json, retry_count, stage_score, updated_at_ms)
                VALUES (?, ?, ?, ?, 0, 0, ?)`, [round.id, stage.number, team.campfire_id, JSON.stringify(state), timestamp]);
            runtimeTeams.set(teamKey(round.id, stage.number, team.campfire_id), {
                round, stage, campfireId: Number(team.campfire_id), state,
                lastTickMs: timestamp, accumulatorMs: 0, lastPersistedAtMs: timestamp,
                completedPersisted: false
            });
        }
        return teams;
    }

    async function hydrateRuntime(round, roundState, campfireId) {
        const key = teamKey(round.id, roundState.stage_number, campfireId);
        if (runtimeTeams.has(key)) return runtimeTeams.get(key);
        if (Number(roundState.stage_number) === 1) {
            const sharedKey = worldKey(round.id, 1);
            if (sharedRuntimes.has(sharedKey)) return sharedRuntimes.get(sharedKey);
            const teams = await participatingTeams(round);
            const configuredTeams = [];
            for (const team of teams) {
                const assignments = (await assignmentsForCampfire(round.id, team.campfire_id)).map(identityAssignment);
                configuredTeams.push({ ...team, playerCount: assignments.length, assignments });
            }
            const stage = CarryTheFlame.getSharedStage(1, configuredTeams);
            const rows = await all(database, `SELECT * FROM campfire_challenge_carry_flame_teams
                WHERE round_id = ? AND stage_number = 1 ORDER BY campfire_id`, [round.id]);
            if (!rows.length) return null;
            let state = parseState(rows[0]);
            if (state.version !== 3 || !state.shared_world) state = Physics.createSharedInitialState(stage, configuredTeams);
            for (const assignment of configuredTeams.flatMap(team => team.assignments)) {
                const keyForSequence = sequenceKey(round.id, 1, assignment.id);
                if (!sequenceByAssignment.has(keyForSequence)) {
                    const latest = await get(database, `SELECT MAX(command_sequence) AS latest
                        FROM campfire_challenge_carry_flame_commands WHERE round_id = ? AND stage_number = 1 AND assignment_id = ?`, [round.id, assignment.id]);
                    sequenceByAssignment.set(keyForSequence, Number(latest && latest.latest || 0));
                }
            }
            const timestamp = Number(nowMs());
            const runtime = {
                round,
                stage,
                state,
                lastTickMs: timestamp,
                accumulatorMs: 0,
                lastPersistedAtMs: timestamp,
                completedPersisted: rows.length > 0 && rows.every(item => item.completed_at_ms !== null),
                persistedCampfires: new Set(rows.filter(item => item.completed_at_ms !== null).map(item => Number(item.campfire_id)))
            };
            sharedRuntimes.set(sharedKey, runtime);
            for (const team of configuredTeams) runtimeTeams.set(teamKey(round.id, 1, team.campfire_id), runtime);
            return runtime;
        }
        const row = await teamRow(round.id, roundState.stage_number, campfireId);
        if (!row) return null;
        const assignments = await assignmentsForCampfire(round.id, campfireId);
        const stage = CarryTheFlame.getStage(roundState.stage_number, assignments.length);
        let state = parseState(row);
        if (state.version !== 2) state = Physics.createInitialState(stage, assignments);
        for (const assignment of assignments) {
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
            round, stage, campfireId: Number(campfireId), state,
            lastTickMs: timestamp, accumulatorMs: 0, lastPersistedAtMs: timestamp,
            completedPersisted: row.completed_at_ms !== null
        };
        runtimeTeams.set(key, runtime);
        return runtime;
    }

    async function persistRuntime(runtime, force = false) {
        const timestamp = Number(nowMs());
        if (!force && timestamp - runtime.lastPersistedAtMs < CHECKPOINT_PERSIST_MS) return;
        if (runtime.state.shared_world) {
            const serialized = JSON.stringify(runtime.state);
            for (const objective of runtime.state.objectives) {
                await run(database, `UPDATE campfire_challenge_carry_flame_teams
                    SET state_json = ?, retry_count = ?, updated_at_ms = ?
                    WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [
                    serialized, Number(objective.retry_count || 0), timestamp,
                    runtime.round.id, runtime.stage.number, objective.campfire_id
                ]);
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
            const newlyCompleted = runtime.state.objectives.filter(objective =>
                objective.completed && !runtime.persistedCampfires.has(Number(objective.campfire_id))
            );
            if (newlyCompleted.length) {
                await run(database, `UPDATE campfire_challenge_carry_flame_teams SET state_json = ?, updated_at_ms = ?
                    WHERE round_id = ? AND stage_number = 1`, [
                    JSON.stringify(runtime.state), Number(nowMs()), runtime.round.id
                ]);
            }
            for (const objective of newlyCompleted) {
                objective.completion_elapsed_ms = currentTiming.elapsedMs;
                await run(database, `UPDATE campfire_challenge_carry_flame_teams SET
                    state_json = ?, retry_count = ?, completed_at_ms = COALESCE(completed_at_ms, ?),
                    elapsed_ms = COALESCE(elapsed_ms, ?), stage_score = 0, updated_at_ms = ?
                    WHERE round_id = ? AND stage_number = 1 AND campfire_id = ?`, [
                    JSON.stringify(runtime.state), Number(objective.retry_count || 0), Number(objective.completed_at_ms || nowMs()),
                    currentTiming.elapsedMs, Number(nowMs()), runtime.round.id, objective.campfire_id
                ]);
                runtime.persistedCampfires.add(Number(objective.campfire_id));
            }
            runtime.completedPersisted = Boolean(runtime.state.completed && runtime.persistedCampfires.size === runtime.state.objectives.length);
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
        const meaningful = new Set(['flame_pickup', 'flame_handoff', 'beacon_delivery', 'stack_assist', 'platform_assist', 'rescue_assist']);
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
        const counts = await get(database, `SELECT COUNT(*) AS total,
            SUM(CASE WHEN completed_at_ms IS NOT NULL THEN 1 ELSE 0 END) AS completed
            FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = ?`, [round.id, roundState.stage_number]);
        const expired = timing(roundState).remainingMs <= 0;
        if ((Number(counts && counts.total || 0) > 0 && Number(counts.completed || 0) === Number(counts.total)) || expired) {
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
        if (Number(roundState.stage_number) === 1 && rows.length) {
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
        let changed = false;
        for (const row of rows) {
            const runtime = await hydrateRuntime(round, roundState, row.campfire_id);
            if (!runtime || runtime.completedPersisted) continue;
            const expired = Physics.expireDisconnects(runtime.state, timestamp, CarryTheFlame.RECONNECT_GRACE_MS);
            if (expired.changed) { runtime.state = expired.state; changed = true; }
            const events = simulateRuntime(runtime, timestamp);
            if (events.length) changed = true;
            await scoreCompletion(runtime, roundState);
            await persistRuntime(runtime, events.length > 0 || runtime.state.completed);
        }
        await resolveRoundIfNeeded(round, roundState);
        return changed || rows.length > 0;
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
                : runtime.state.shared_world
                    ? Physics.passSharedFlame(runtime.stage, runtime.state, assignment.id)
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
            if (Number(state.stage_number) === 1) {
                const runtime = await hydrateRuntime(round, state, id);
                const teamStage = runtime && runtime.stage.teams.find(team => Number(team.campfire_id) === id);
                const objective = runtime && Physics.sharedObjective(runtime.state, id);
                const flame = runtime && Physics.sharedFlame(runtime.state, id);
                if (!runtime || !teamStage || !objective || !flame) throw new CarryTheFlameLiveError('That Campfire world is unavailable.', 'CARRY_FLAME_RESET_UNAVAILABLE', 409);
                runtime.state.keepers.filter(keeper => Number(keeper.campfire_id) === id).forEach((keeper, index) => {
                    const spawn = teamStage.spawns[index];
                    keeper.x = spawn.x; keeper.y = spawn.y; keeper.safe_x = spawn.x; keeper.safe_y = spawn.y;
                    keeper.vx = 0; keeper.vy = 0; keeper.grounded = true; keeper.support_assignment_id = null;
                    keeper.respawning_until_ms = null;
                    const controls = runtime.state.inputs[String(keeper.assignment_id)];
                    if (controls) { controls.left = false; controls.right = false; controls.jump_buffered = false; }
                });
                flame.bearer_assignment_id = null;
                flame.x = teamStage.flameSpawn.x; flame.y = teamStage.flameSpawn.y;
                flame.checkpoint_x = teamStage.flameCheckpoint.x; flame.checkpoint_y = teamStage.flameCheckpoint.y;
                objective.retry_count += 1;
                runtime.state.retry_count += 1;
                runtime.state.message = `${objective.name} is ready to try again together.`;
                await persistRuntime(runtime, true);
                return { reset: true, campfire_id: id };
            }
            const assignments = await assignmentsForCampfire(round.id, id);
            const stage = CarryTheFlame.getStage(state.stage_number, assignments.length);
            const next = Physics.createInitialState(stage, assignments);
            next.retry_count = Number(row.retry_count || 0) + 1;
            const timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_teams SET state_json = ?, retry_count = ?, updated_at_ms = ?
                WHERE round_id = ? AND stage_number = ? AND campfire_id = ?`, [JSON.stringify(next), next.retry_count, timestamp, round.id, state.stage_number, id]);
            runtimeTeams.set(teamKey(round.id, state.stage_number, id), { round, stage, campfireId: id, state: next, lastTickMs: timestamp, accumulatorMs: 0, lastPersistedAtMs: timestamp, completedPersisted: false });
            return { reset: true, campfire_id: id };
        });
    }

    async function nextStage(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const state = await resolveRoundIfNeeded(round, await ensureRoundState(round));
            if (Number(state.stage_number) === 1) throw new CarryTheFlameLiveError('This accepted prototype ends after shared-world Stage 1.', 'CARRY_FLAME_PROTOTYPE_COMPLETE', 409);
            if (state.phase !== PHASE_RESOLVED || Number(state.stage_number) >= 3) throw new CarryTheFlameLiveError('Resolve the current stage before proceeding.', 'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE', 409);
            const next = Number(state.stage_number) + 1, timestamp = Number(nowMs());
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET stage_number = ?, phase = 'prepared', stage_started_at_ms = NULL,
                paused_at_ms = NULL, accumulated_pause_ms = 0, stage_resolved_at_ms = NULL, updated_at_ms = ? WHERE round_id = ?`, [next, timestamp, round.id]);
            activeRounds.delete(Number(round.id));
            return { stage_number: next, phase: PHASE_PREPARED };
        });
    }

    async function completeMission(round) {
        return serialize(async () => {
            assertMissionRound(round, ['active', 'paused']);
            const state = await resolveRoundIfNeeded(round, await ensureRoundState(round));
            let acceptedPrototypeComplete = false;
            if (Number(state.stage_number) === 1 && state.phase === PHASE_RESOLVED) {
                const counts = await get(database, `SELECT COUNT(*) AS total,
                    SUM(CASE WHEN completed_at_ms IS NOT NULL THEN 1 ELSE 0 END) AS completed
                    FROM campfire_challenge_carry_flame_teams WHERE round_id = ? AND stage_number = 1`, [round.id]);
                acceptedPrototypeComplete = Number(counts && counts.total || 0) > 0 && Number(counts.completed || 0) === Number(counts.total);
            }
            const legacyComplete = Number(state.stage_number) === 3 && state.phase === PHASE_RESOLVED;
            if (!acceptedPrototypeComplete && !legacyComplete) throw new CarryTheFlameLiveError('The current accepted Carry the Flame experience must resolve first.', 'CARRY_FLAME_COMPLETE_UNAVAILABLE', 409);
            await run(database, `UPDATE campfire_challenge_carry_flame_rounds SET phase = 'mission-complete', updated_at_ms = ? WHERE round_id = ?`, [Number(nowMs()), round.id]);
            return { complete: true };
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
            WHERE t.round_id = ? GROUP BY t.campfire_id, g.name`, [roundId]);
        return CarryTheFlame.rankResults(rows);
    }

    async function getContributionSummary(roundId, stageNumber, identityMetadata = {}) {
        const rows = await all(database, `SELECT assignment_id, youth_id, campfire_id,
            SUM(CASE WHEN event_type = 'flame_handoff' THEN 1 ELSE 0 END) AS flame_handoffs,
            SUM(CASE WHEN event_type = 'stack_assist' THEN 1 ELSE 0 END) AS stack_assists,
            SUM(CASE WHEN event_type IN ('stack_assist', 'platform_assist', 'rescue_assist') THEN 1 ELSE 0 END) AS objective_assists,
            SUM(CASE WHEN target_campfire_id IS NOT NULL AND target_campfire_id != campfire_id THEN 1 ELSE 0 END) AS cross_campfire_assists,
            SUM(CASE WHEN event_type = 'beacon_delivery' THEN 1 ELSE 0 END) AS beacon_contributions,
            COUNT(*) AS total_meaningful_contributions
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
                            version: 3,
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
                    stage_score: Number(roundState.stage_number) === 1 ? 0 : Number(row && row.stage_score || 0), state: publicState,
                    stage: sharedTeam || stage || (Number(team.controller_count) >= 3 && Number(team.controller_count) <= 5 ? CarryTheFlame.getStage(roundState.stage_number, Number(team.controller_count)) : null)
                });
            }
            const currentTiming = timing(roundState);
            const identityMetadata = sharedPublicState?.identities || {};
            for (const controller of (Array.isArray(snapshotControllers) ? snapshotControllers : [])) {
                const identity = identityMetadata[String(controller.id)];
                if (!identity) continue;
                const name = String(controller.name || '').trim() || identity.name;
                identity.name = name;
                identity.initials = CarryTheFlame.initialsForName(name);
                identity.profile_picture = CarryTheFlame.safeProfilePicture(controller.profile_picture);
            }
            if (sharedPublicState) delete sharedPublicState.identities;
            const results = Number(roundState.stage_number) === 1 ? [] :
                roundState.phase === PHASE_COMPLETE || (Number(roundState.stage_number) === 3 && roundState.phase === PHASE_RESOLVED) ? await getResults(round.id) : [];
            const contributions = Number(roundState.stage_number) === 1 && [PHASE_RESOLVED, PHASE_COMPLETE].includes(roundState.phase)
                ? await getContributionSummary(round.id, 1, identityMetadata)
                : [];
            const litCount = teams.filter(team => team.completed || team.helper_unlocked).length;
            return Object.freeze({
                mission_id: CarryTheFlame.MISSION_ID, game_key: CarryTheFlame.MISSION_GAME_KEY,
                title: CarryTheFlame.title, declaration: CarryTheFlame.canonicalDeclaration,
                phase: roundState.phase, ready: roundState.phase === PHASE_PREPARED,
                stage_number: Number(roundState.stage_number), stage_total: Number(roundState.stage_number) === 1 ? 1 : 3,
                stage: CarryTheFlame.STAGES[Number(roundState.stage_number) - 1],
                shared_world: Boolean(sharedPublicState),
                world: sharedPublicState ? { stage: sharedStage, state: sharedPublicState } : null,
                identity_metadata: identityMetadata,
                participant_count: sharedPublicState?.keepers?.length || teams.reduce((sum, team) => sum + team.controller_count, 0),
                campfires_lit: litCount,
                campfires_total: teams.length,
                overall_stage_elapsed_ms: sharedPublicState?.completed ? currentTiming.elapsedMs : null,
                formation: Number(roundState.stage_number) === 1 ? CarryTheFlame.STAGES[0].formation : null,
                timer: {
                    duration_ms: CarryTheFlame.STAGE_DURATION_MS, elapsed_ms: currentTiming.elapsedMs, remaining_ms: currentTiming.remainingMs,
                    started_at_ms: roundState.stage_started_at_ms === null ? null : Number(roundState.stage_started_at_ms),
                    paused: roundState.paused_at_ms !== null, expired: currentTiming.remainingMs <= 0,
                    label: roundState.phase === PHASE_PREPARED ? 'READY' : null
                },
                teams, all_campfires_completed: teams.length > 0 && teams.every(team => team.completed),
                can_start_stage: roundState.phase === PHASE_PREPARED,
                can_next_stage: roundState.phase === PHASE_RESOLVED && Number(roundState.stage_number) > 1 && Number(roundState.stage_number) < 3,
                can_complete_round: roundState.phase === PHASE_RESOLVED && (
                    Number(roundState.stage_number) === 3 ||
                    (Number(roundState.stage_number) === 1 && teams.length > 0 && teams.every(team => team.completed))
                ),
                reconnect_grace_ms: CarryTheFlame.RECONNECT_GRACE_MS,
                simulation_hz: CarryTheFlame.SIMULATION_HZ,
                results, contributions,
                outcome: sharedPublicState?.completed ? 'all-campfires-lit' : null,
                badge_eligible: false,
                generated_at_ms: Number(nowMs())
            });
        });
    }

    return Object.freeze({
        getPublicState, startStage, input, realtimeInput, passFlame, tickActive,
        pauseStage, resumeStage, resetCampfire, nextStage, completeMission,
        markDisconnected, getResults
    });
}

module.exports = Object.freeze({
    SCHEMA_SQL, PHASE_PREPARED, PHASE_ACTIVE, PHASE_RESOLVED, PHASE_COMPLETE,
    CHECKPOINT_PERSIST_MS, CarryTheFlameLiveError, ensureCarryTheFlameSchema,
    createCarryTheFlameLiveService
});
