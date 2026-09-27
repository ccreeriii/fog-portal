'use strict';

const CarryTheFlame =
    require(
        './carry-the-flame'
    );

const PHASE_PREPARED = 'prepared';
const PHASE_ACTIVE = 'active';
const PHASE_RESOLVED = 'resolved';
const PHASE_COMPLETE = 'mission-complete';

class CarryTheFlameLiveError extends Error {
    constructor(
        message,
        code = 'CARRY_THE_FLAME_ERROR',
        statusCode = 400
    ) {
        super(message);
        this.name = 'CarryTheFlameLiveError';
        this.code = code;
        this.statusCode = statusCode;
    }
}

function run(database, sql, params = []) {
    return new Promise(
        (resolve, reject) => {
            database.run(
                sql,
                params,
                function callback(error) {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve({
                        lastID: this.lastID,
                        changes: this.changes
                    });
                }
            );
        }
    );
}

function get(database, sql, params = []) {
    return new Promise(
        (resolve, reject) => {
            database.get(
                sql,
                params,
                (error, row) =>
                    error
                        ? reject(error)
                        : resolve(row || null)
            );
        }
    );
}

function all(database, sql, params = []) {
    return new Promise(
        (resolve, reject) => {
            database.all(
                sql,
                params,
                (error, rows) =>
                    error
                        ? reject(error)
                        : resolve(rows || [])
            );
        }
    );
}

function exec(database, sql) {
    return new Promise(
        (resolve, reject) => {
            database.exec(
                sql,
                error =>
                    error
                        ? reject(error)
                        : resolve()
            );
        }
    );
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS
    campfire_challenge_carry_flame_rounds (
        round_id INTEGER PRIMARY KEY,
        stage_number INTEGER NOT NULL DEFAULT 1
            CHECK (stage_number BETWEEN 1 AND 3),
        phase TEXT NOT NULL DEFAULT 'prepared'
            CHECK (phase IN ('prepared', 'active', 'resolved', 'mission-complete')),
        stage_started_at_ms INTEGER,
        paused_at_ms INTEGER,
        accumulated_pause_ms INTEGER NOT NULL DEFAULT 0
            CHECK (accumulated_pause_ms >= 0),
        stage_resolved_at_ms INTEGER,
        created_at_ms INTEGER NOT NULL,
        updated_at_ms INTEGER NOT NULL,
        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE
    );

CREATE TABLE IF NOT EXISTS
    campfire_challenge_carry_flame_teams (
        round_id INTEGER NOT NULL,
        stage_number INTEGER NOT NULL
            CHECK (stage_number BETWEEN 1 AND 3),
        campfire_id INTEGER NOT NULL,
        state_json TEXT NOT NULL,
        retry_count INTEGER NOT NULL DEFAULT 0
            CHECK (retry_count >= 0),
        completed_at_ms INTEGER,
        elapsed_ms INTEGER,
        stage_score INTEGER NOT NULL DEFAULT 0
            CHECK (stage_score >= 0),
        updated_at_ms INTEGER NOT NULL,
        PRIMARY KEY (round_id, stage_number, campfire_id),
        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,
        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id)
    );

CREATE TABLE IF NOT EXISTS
    campfire_challenge_carry_flame_commands (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        round_id INTEGER NOT NULL,
        stage_number INTEGER NOT NULL,
        campfire_id INTEGER NOT NULL,
        assignment_id INTEGER NOT NULL,
        command_id TEXT NOT NULL,
        command_sequence INTEGER NOT NULL
            CHECK (command_sequence > 0),
        command_type TEXT NOT NULL
            CHECK (command_type IN ('move', 'action')),
        result_json TEXT NOT NULL,
        created_at_ms INTEGER NOT NULL,
        UNIQUE (round_id, stage_number, campfire_id, command_id),
        UNIQUE (round_id, stage_number, assignment_id, command_sequence),
        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,
        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id),
        FOREIGN KEY (assignment_id)
            REFERENCES campfire_challenge_controller_assignments(id)
    );

CREATE INDEX IF NOT EXISTS
    idx_carry_flame_teams_round_stage
ON campfire_challenge_carry_flame_teams (
    round_id,
    stage_number,
    completed_at_ms
);

CREATE INDEX IF NOT EXISTS
    idx_carry_flame_commands_assignment
ON campfire_challenge_carry_flame_commands (
    round_id,
    stage_number,
    assignment_id,
    command_sequence DESC
);
`;

async function ensureCarryTheFlameSchema(database) {
    if (!database || typeof database.exec !== 'function') {
        throw new TypeError('A SQLite database is required.');
    }

    await exec(database, SCHEMA_SQL);
}

function positiveInteger(value) {
    const number =
        typeof value === 'number'
            ? value
            : typeof value === 'string' && /^[1-9]\d*$/.test(value)
                ? Number(value)
                : NaN;

    return Number.isSafeInteger(number) && number > 0
        ? number
        : null;
}

function assertMissionRound(round, allowedStatuses = ['active', 'paused']) {
    if (!round || !positiveInteger(round.id)) {
        throw new CarryTheFlameLiveError(
            'A valid Challenge round is required.',
            'CARRY_FLAME_ROUND_REQUIRED'
        );
    }

    if (round.game_key !== CarryTheFlame.MISSION_GAME_KEY) {
        throw new CarryTheFlameLiveError(
            'This round is not Carry the Flame.',
            'CARRY_FLAME_GAME_KEY_MISMATCH',
            409
        );
    }

    if (
        Array.isArray(allowedStatuses) &&
        !allowedStatuses.includes(round.status)
    ) {
        throw new CarryTheFlameLiveError(
            'Carry the Flame is not available in this round state.',
            'CARRY_FLAME_ROUND_STATE_MISMATCH',
            409
        );
    }

    return round;
}

function parseState(row) {
    try {
        return JSON.parse(row.state_json);
    } catch (error) {
        throw new CarryTheFlameLiveError(
            'Authoritative Keeper state is invalid.',
            'CARRY_FLAME_STATE_INVALID',
            500
        );
    }
}

function normalizeCommand(input) {
    const commandId =
        typeof input.command_id === 'string'
            ? input.command_id.trim()
            : '';
    const commandSequence =
        positiveInteger(input.command_sequence);

    if (
        commandId.length < 8 ||
        commandId.length > 128 ||
        !/^[A-Za-z0-9._:-]+$/.test(commandId) ||
        !commandSequence
    ) {
        throw new CarryTheFlameLiveError(
            'A valid command ID and increasing sequence are required.',
            'CARRY_FLAME_COMMAND_INVALID'
        );
    }

    return {
        commandId,
        commandSequence
    };
}

function createCarryTheFlameLiveService({
    database,
    engineService,
    nowMs = () => Date.now()
}) {
    if (!database || typeof database.run !== 'function') {
        throw new TypeError('A SQLite database is required.');
    }

    if (
        !engineService ||
        typeof engineService.getControllerAssignment !== 'function' ||
        typeof engineService.applyControllerScore !== 'function'
    ) {
        throw new TypeError(
            'An authoritative Challenge engine service is required.'
        );
    }

    let mutationTail =
        Promise.resolve();

    function serialize(operation) {
        const result =
            mutationTail.then(operation, operation);

        mutationTail =
            result.catch(() => {});

        return result;
    }

    async function getRoundState(roundId) {
        return get(
            database,
            `SELECT *
             FROM campfire_challenge_carry_flame_rounds
             WHERE round_id = ?`,
            [roundId]
        );
    }

    async function ensureRoundState(round) {
        assertMissionRound(
            round,
            ['setup', 'active', 'paused', 'completed']
        );

        let state =
            await getRoundState(round.id);

        if (state) {
            return state;
        }

        const timestamp =
            Number(nowMs());

        await run(
            database,
            `INSERT OR IGNORE INTO
                campfire_challenge_carry_flame_rounds (
                    round_id,
                    stage_number,
                    phase,
                    created_at_ms,
                    updated_at_ms
                )
             VALUES (?, 1, 'prepared', ?, ?)`,
            [round.id, timestamp, timestamp]
        );

        state =
            await getRoundState(round.id);

        if (!state) {
            throw new CarryTheFlameLiveError(
                'Unable to initialize Carry the Flame.',
                'CARRY_FLAME_STATE_MISSING',
                500
            );
        }

        return state;
    }

    async function assignmentsForCampfire(roundId, campfireId) {
        return all(
            database,
            `SELECT
                id,
                youth_id,
                slot_number,
                campfire_id,
                round_id,
                challenge_id
             FROM campfire_challenge_controller_assignments
             WHERE round_id = ?
               AND campfire_id = ?
               AND released_at IS NULL
             ORDER BY slot_number`,
            [roundId, campfireId]
        );
    }

    async function participatingTeams(round) {
        return all(
            database,
            `SELECT
                t.campfire_id,
                g.name
             FROM campfire_challenge_teams t
             JOIN small_groups g
               ON g.id = t.campfire_id
             WHERE t.challenge_id = ?
             ORDER BY lower(g.name), g.id`,
            [round.challenge_id]
        );
    }

    async function teamRow(roundId, stageNumber, campfireId) {
        return get(
            database,
            `SELECT *
             FROM campfire_challenge_carry_flame_teams
             WHERE round_id = ?
               AND stage_number = ?
               AND campfire_id = ?`,
            [roundId, stageNumber, campfireId]
        );
    }

    function timing(roundState, timestamp = Number(nowMs())) {
        const started =
            Number(roundState.stage_started_at_ms || 0);

        if (!started) {
            return {
                elapsedMs: 0,
                remainingMs: CarryTheFlame.STAGE_DURATION_MS
            };
        }

        const stoppedAt =
            roundState.phase === PHASE_RESOLVED ||
            roundState.phase === PHASE_COMPLETE
                ? Number(roundState.stage_resolved_at_ms || timestamp)
                : roundState.paused_at_ms !== null
                    ? Number(roundState.paused_at_ms)
                    : timestamp;

        const elapsedMs =
            Math.max(
                0,
                stoppedAt -
                    started -
                    Number(roundState.accumulated_pause_ms || 0)
            );

        return {
            elapsedMs,
            remainingMs:
                Math.max(
                    0,
                    CarryTheFlame.STAGE_DURATION_MS - elapsedMs
                )
        };
    }

    async function initializeStageTeams(round, roundState) {
        const stage =
            CarryTheFlame.getStage(roundState.stage_number);
        const teams =
            await participatingTeams(round);

        if (teams.length < 1) {
            throw new CarryTheFlameLiveError(
                'Carry the Flame requires participating Campfires.',
                'CARRY_FLAME_TEAMS_REQUIRED',
                409
            );
        }

        const timestamp =
            Number(nowMs());

        for (const team of teams) {
            const assignments =
                await assignmentsForCampfire(
                    round.id,
                    team.campfire_id
                );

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

            const initialState =
                CarryTheFlame.createInitialTeamState(
                    stage,
                    assignments
                );

            await run(
                database,
                `INSERT OR IGNORE INTO
                    campfire_challenge_carry_flame_teams (
                        round_id,
                        stage_number,
                        campfire_id,
                        state_json,
                        retry_count,
                        stage_score,
                        updated_at_ms
                    )
                 VALUES (?, ?, ?, ?, 0, 0, ?)`,
                [
                    round.id,
                    stage.number,
                    team.campfire_id,
                    JSON.stringify(initialState),
                    timestamp
                ]
            );
        }

        return teams;
    }

    async function expireDisconnectedKeepers(round, roundState) {
        if (roundState.phase !== PHASE_ACTIVE) {
            return;
        }

        const rows =
            await all(
                database,
                `SELECT *
                 FROM campfire_challenge_carry_flame_teams
                 WHERE round_id = ? AND stage_number = ?`,
                [round.id, roundState.stage_number]
            );
        const timestamp =
            Number(nowMs());

        for (const row of rows) {
            const state =
                parseState(row);
            let changed =
                false;

            for (const keeper of state.keepers) {
                if (
                    keeper.disconnected_at_ms !== null &&
                    timestamp - Number(keeper.disconnected_at_ms) >=
                        CarryTheFlame.RECONNECT_GRACE_MS &&
                    Number(state.flame.bearer_assignment_id) ===
                        Number(keeper.assignment_id)
                ) {
                    state.flame.bearer_assignment_id = null;
                    state.flame.x = Number(keeper.safe_x);
                    state.flame.y = Number(keeper.safe_y);
                    changed = true;
                }
            }

            if (changed) {
                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_teams
                     SET state_json = ?, updated_at_ms = ?
                     WHERE round_id = ?
                       AND stage_number = ?
                       AND campfire_id = ?`,
                    [
                        JSON.stringify(state),
                        timestamp,
                        round.id,
                        roundState.stage_number,
                        row.campfire_id
                    ]
                );
            }
        }
    }

    async function resolveIfNeeded(round, roundState) {
        if (roundState.phase !== PHASE_ACTIVE) {
            return roundState;
        }

        const currentTiming =
            timing(roundState);
        const counts =
            await get(
                database,
                `SELECT
                    COUNT(*) AS total,
                    SUM(CASE WHEN completed_at_ms IS NOT NULL THEN 1 ELSE 0 END)
                        AS completed
                 FROM campfire_challenge_carry_flame_teams
                 WHERE round_id = ? AND stage_number = ?`,
                [round.id, roundState.stage_number]
            );
        const total =
            Number(counts && counts.total || 0);
        const completed =
            Number(counts && counts.completed || 0);

        if (
            total > 0 &&
            (completed === total || currentTiming.remainingMs <= 0)
        ) {
            const timestamp =
                Number(nowMs());

            await run(
                database,
                `UPDATE campfire_challenge_carry_flame_rounds
                 SET phase = 'resolved',
                     stage_resolved_at_ms = ?,
                     updated_at_ms = ?
                 WHERE round_id = ? AND phase = 'active'`,
                [timestamp, timestamp, round.id]
            );

            return getRoundState(round.id);
        }

        return roundState;
    }

    async function requireController(round, assignmentId, actor) {
        const id =
            positiveInteger(assignmentId);
        const youthId =
            positiveInteger(actor && actor.youthId);

        if (!id || !youthId) {
            throw new CarryTheFlameLiveError(
                'A valid controller assignment is required.',
                'CARRY_FLAME_CONTROLLER_REQUIRED',
                403
            );
        }

        const assignment =
            await engineService.getControllerAssignment(id);

        if (
            Number(assignment.round_id) !== Number(round.id) ||
            Number(assignment.challenge_id) !== Number(round.challenge_id)
        ) {
            throw new CarryTheFlameLiveError(
                'Controller assignment belongs to another round.',
                'CARRY_FLAME_ASSIGNMENT_MISMATCH',
                403
            );
        }

        if (Number(assignment.youth_id) !== youthId) {
            throw new CarryTheFlameLiveError(
                'This Keeper belongs to another member.',
                'CARRY_FLAME_CONTROLLER_IDENTITY_MISMATCH',
                403
            );
        }

        return assignment;
    }

    async function reconnectStateKeeper(roundState, assignment) {
        const row =
            await teamRow(
                assignment.round_id,
                roundState.stage_number,
                assignment.campfire_id
            );

        if (!row) {
            throw new CarryTheFlameLiveError(
                'This Campfire has no active stage state.',
                'CARRY_FLAME_TEAM_STATE_MISSING',
                409
            );
        }

        const state =
            parseState(row);
        const keeper =
            state.keepers.find(
                item =>
                    Number(item.assignment_id) === Number(assignment.id)
            );

        if (!keeper) {
            throw new CarryTheFlameLiveError(
                'This assignment is not a Keeper in the current stage.',
                'CARRY_FLAME_KEEPER_MISMATCH',
                403
            );
        }

        if (keeper.disconnected_at_ms !== null) {
            keeper.disconnected_at_ms = null;

            await run(
                database,
                `UPDATE campfire_challenge_carry_flame_teams
                 SET state_json = ?, updated_at_ms = ?
                 WHERE round_id = ?
                   AND stage_number = ?
                   AND campfire_id = ?`,
                [
                    JSON.stringify(state),
                    Number(nowMs()),
                    assignment.round_id,
                    roundState.stage_number,
                    assignment.campfire_id
                ]
            );
        }

        return {
            row,
            state,
            keeper
        };
    }

    async function existingCommand(
        round,
        roundState,
        assignment,
        commandId
    ) {
        return get(
            database,
            `SELECT result_json
             FROM campfire_challenge_carry_flame_commands
             WHERE round_id = ?
               AND stage_number = ?
               AND campfire_id = ?
               AND command_id = ?`,
            [
                round.id,
                roundState.stage_number,
                assignment.campfire_id,
                commandId
            ]
        );
    }

    async function assertFreshSequence(
        round,
        roundState,
        assignment,
        commandSequence
    ) {
        const latest =
            await get(
                database,
                `SELECT MAX(command_sequence) AS latest
                 FROM campfire_challenge_carry_flame_commands
                 WHERE round_id = ?
                   AND stage_number = ?
                   AND assignment_id = ?`,
                [round.id, roundState.stage_number, assignment.id]
            );

        if (
            latest &&
            latest.latest !== null &&
            commandSequence <= Number(latest.latest)
        ) {
            throw new CarryTheFlameLiveError(
                'This Keeper command is stale.',
                'CARRY_FLAME_STALE_COMMAND',
                409
            );
        }
    }

    async function recordCommand({
        round,
        roundState,
        assignment,
        command,
        type,
        result
    }) {
        await run(
            database,
            `INSERT INTO campfire_challenge_carry_flame_commands (
                round_id,
                stage_number,
                campfire_id,
                assignment_id,
                command_id,
                command_sequence,
                command_type,
                result_json,
                created_at_ms
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                round.id,
                roundState.stage_number,
                assignment.campfire_id,
                assignment.id,
                command.commandId,
                command.commandSequence,
                type,
                JSON.stringify(result),
                Number(nowMs())
            ]
        );
    }

    async function startStage(round) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active']);
                let roundState =
                    await ensureRoundState(round);

                if (roundState.phase !== PHASE_PREPARED) {
                    throw new CarryTheFlameLiveError(
                        'The current stage is not prepared.',
                        'CARRY_FLAME_STAGE_NOT_PREPARED',
                        409
                    );
                }

                await initializeStageTeams(round, roundState);

                const timestamp =
                    Number(nowMs());

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET phase = 'active',
                         stage_started_at_ms = ?,
                         paused_at_ms = NULL,
                         accumulated_pause_ms = 0,
                         stage_resolved_at_ms = NULL,
                         updated_at_ms = ?
                     WHERE round_id = ? AND phase = 'prepared'`,
                    [timestamp, timestamp, round.id]
                );

                roundState =
                    await getRoundState(round.id);

                return {
                    stage_number: Number(roundState.stage_number),
                    phase: roundState.phase,
                    deadline_at_ms:
                        timestamp + CarryTheFlame.STAGE_DURATION_MS
                };
            }
        );
    }

    async function applyControllerCommand(round, input, actor, type) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active']);
                let roundState =
                    await ensureRoundState(round);
                roundState =
                    await resolveIfNeeded(round, roundState);

                if (roundState.phase !== PHASE_ACTIVE) {
                    throw new CarryTheFlameLiveError(
                        'The current stage is not accepting commands.',
                        'CARRY_FLAME_STAGE_NOT_ACTIVE',
                        409
                    );
                }

                if (
                    Number(input && input.stage_number) !==
                    Number(roundState.stage_number)
                ) {
                    throw new CarryTheFlameLiveError(
                        'This command targets a stale stage.',
                        'CARRY_FLAME_STAGE_MISMATCH',
                        409
                    );
                }

                const command =
                    normalizeCommand(input || {});
                const assignment =
                    await requireController(
                        round,
                        input && input.assignment_id,
                        actor
                    );
                const duplicate =
                    await existingCommand(
                        round,
                        roundState,
                        assignment,
                        command.commandId
                    );

                if (duplicate) {
                    return {
                        ...JSON.parse(duplicate.result_json),
                        duplicate: true
                    };
                }

                await assertFreshSequence(
                    round,
                    roundState,
                    assignment,
                    command.commandSequence
                );
                await expireDisconnectedKeepers(round, roundState);

                const current =
                    await reconnectStateKeeper(roundState, assignment);

                if (current.row.completed_at_ms !== null) {
                    throw new CarryTheFlameLiveError(
                        'This Campfire already completed the stage.',
                        'CARRY_FLAME_TEAM_COMPLETED',
                        409
                    );
                }

                const stage =
                    CarryTheFlame.getStage(roundState.stage_number);
                const domainResult =
                    type === 'move'
                        ? CarryTheFlame.moveKeeper({
                            stage,
                            state: current.state,
                            assignmentId: assignment.id,
                            direction: input && input.direction
                        })
                        : CarryTheFlame.performAction({
                            stage,
                            state: current.state,
                            assignmentId: assignment.id
                        });

                let nextState =
                    domainResult.state;
                let retryCount =
                    Number(current.row.retry_count || 0);
                let stageScore =
                    0;
                let completedAtMs =
                    null;
                let elapsedMs =
                    null;

                if (domainResult.hazard) {
                    const assignments =
                        await assignmentsForCampfire(
                            round.id,
                            assignment.campfire_id
                        );
                    const disconnected =
                        new Map(
                            current.state.keepers.map(
                                keeper => [
                                    Number(keeper.assignment_id),
                                    keeper.disconnected_at_ms
                                ]
                            )
                        );

                    nextState =
                        CarryTheFlame.createInitialTeamState(
                            stage,
                            assignments
                        );
                    nextState.keepers.forEach(
                        keeper => {
                            keeper.disconnected_at_ms =
                                disconnected.get(
                                    Number(keeper.assignment_id)
                                ) || null;
                        }
                    );
                    retryCount += 1;
                }

                if (domainResult.completed) {
                    const currentTiming =
                        timing(roundState);
                    completedAtMs =
                        Number(nowMs());
                    elapsedMs =
                        currentTiming.elapsedMs;
                    stageScore =
                        CarryTheFlame.calculateStageScore({
                            remainingMs: currentTiming.remainingMs,
                            retryCount
                        });

                    await engineService.applyControllerScore(
                        round.id,
                        {
                            assignment_id: assignment.id,
                            event_key:
                                `carry-flame:${round.id}:stage:${stage.number}:campfire:${assignment.campfire_id}`,
                            delta: stageScore
                        },
                        actor
                    );
                }

                const timestamp =
                    Number(nowMs());

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_teams
                     SET state_json = ?,
                         retry_count = ?,
                         completed_at_ms = COALESCE(completed_at_ms, ?),
                         elapsed_ms = COALESCE(elapsed_ms, ?),
                         stage_score = CASE
                            WHEN completed_at_ms IS NULL THEN ?
                            ELSE stage_score
                         END,
                         updated_at_ms = ?
                     WHERE round_id = ?
                       AND stage_number = ?
                       AND campfire_id = ?`,
                    [
                        JSON.stringify(nextState),
                        retryCount,
                        completedAtMs,
                        elapsedMs,
                        stageScore,
                        timestamp,
                        round.id,
                        roundState.stage_number,
                        assignment.campfire_id
                    ]
                );

                const result = {
                    accepted: Boolean(domainResult.accepted),
                    reason: domainResult.reason,
                    stage_number: Number(roundState.stage_number),
                    campfire_id: Number(assignment.campfire_id),
                    retry_count: retryCount,
                    completed: Boolean(domainResult.completed),
                    stage_score: stageScore
                };

                await recordCommand({
                    round,
                    roundState,
                    assignment,
                    command,
                    type,
                    result
                });

                await resolveIfNeeded(round, roundState);

                return {
                    ...result,
                    duplicate: false
                };
            }
        );
    }

    async function move(round, input, actor) {
        return applyControllerCommand(round, input, actor, 'move');
    }

    async function action(round, input, actor) {
        return applyControllerCommand(round, input, actor, 'action');
    }

    async function pauseStage(round) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active']);
                const roundState =
                    await ensureRoundState(round);

                if (roundState.phase !== PHASE_ACTIVE) {
                    throw new CarryTheFlameLiveError(
                        'Only an active stage can be paused.',
                        'CARRY_FLAME_STAGE_NOT_ACTIVE',
                        409
                    );
                }

                const timestamp = Number(nowMs());
                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET paused_at_ms = COALESCE(paused_at_ms, ?),
                         updated_at_ms = ?
                     WHERE round_id = ?`,
                    [timestamp, timestamp, round.id]
                );

                return { paused: true };
            }
        );
    }

    async function resumeStage(round) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active', 'paused']);
                const roundState =
                    await ensureRoundState(round);

                if (roundState.phase !== PHASE_ACTIVE) {
                    throw new CarryTheFlameLiveError(
                        'Only the current active stage can resume.',
                        'CARRY_FLAME_STAGE_NOT_ACTIVE',
                        409
                    );
                }

                if (roundState.paused_at_ms === null) {
                    return { already_resumed: true };
                }

                const timestamp = Number(nowMs());
                const pauseDuration =
                    Math.max(
                        0,
                        timestamp - Number(roundState.paused_at_ms)
                    );

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET paused_at_ms = NULL,
                         accumulated_pause_ms = accumulated_pause_ms + ?,
                         updated_at_ms = ?
                     WHERE round_id = ?`,
                    [pauseDuration, timestamp, round.id]
                );

                return { resumed: true };
            }
        );
    }

    async function resetCampfire(round, campfireId) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active', 'paused']);
                const id =
                    positiveInteger(campfireId);
                const roundState =
                    await ensureRoundState(round);

                if (!id || roundState.phase !== PHASE_ACTIVE) {
                    throw new CarryTheFlameLiveError(
                        'An active Campfire stage is required.',
                        'CARRY_FLAME_RESET_INVALID',
                        409
                    );
                }

                const row =
                    await teamRow(round.id, roundState.stage_number, id);

                if (!row || row.completed_at_ms !== null) {
                    throw new CarryTheFlameLiveError(
                        'That Campfire cannot be reset.',
                        'CARRY_FLAME_RESET_UNAVAILABLE',
                        409
                    );
                }

                const assignments =
                    await assignmentsForCampfire(round.id, id);
                const state =
                    CarryTheFlame.createInitialTeamState(
                        roundState.stage_number,
                        assignments
                    );
                const timestamp =
                    Number(nowMs());

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_teams
                     SET state_json = ?,
                         retry_count = retry_count + 1,
                         updated_at_ms = ?
                     WHERE round_id = ?
                       AND stage_number = ?
                       AND campfire_id = ?`,
                    [
                        JSON.stringify(state),
                        timestamp,
                        round.id,
                        roundState.stage_number,
                        id
                    ]
                );

                return { reset: true, campfire_id: id };
            }
        );
    }

    async function nextStage(round) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active', 'paused']);
                const roundState =
                    await resolveIfNeeded(
                        round,
                        await ensureRoundState(round)
                    );

                if (
                    roundState.phase !== PHASE_RESOLVED ||
                    Number(roundState.stage_number) >= 3
                ) {
                    throw new CarryTheFlameLiveError(
                        'Resolve the current stage before proceeding.',
                        'CARRY_FLAME_NEXT_STAGE_UNAVAILABLE',
                        409
                    );
                }

                const next =
                    Number(roundState.stage_number) + 1;
                const timestamp =
                    Number(nowMs());

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET stage_number = ?,
                         phase = 'prepared',
                         stage_started_at_ms = NULL,
                         paused_at_ms = NULL,
                         accumulated_pause_ms = 0,
                         stage_resolved_at_ms = NULL,
                         updated_at_ms = ?
                     WHERE round_id = ?`,
                    [next, timestamp, round.id]
                );

                return { stage_number: next, phase: PHASE_PREPARED };
            }
        );
    }

    async function completeMission(round) {
        return serialize(
            async () => {
                assertMissionRound(round, ['active', 'paused']);
                const roundState =
                    await resolveIfNeeded(
                        round,
                        await ensureRoundState(round)
                    );

                if (
                    Number(roundState.stage_number) !== 3 ||
                    roundState.phase !== PHASE_RESOLVED
                ) {
                    throw new CarryTheFlameLiveError(
                        'Stage 3 must resolve before completing the Mission.',
                        'CARRY_FLAME_COMPLETE_UNAVAILABLE',
                        409
                    );
                }

                const timestamp = Number(nowMs());
                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_rounds
                     SET phase = 'mission-complete', updated_at_ms = ?
                     WHERE round_id = ?`,
                    [timestamp, round.id]
                );

                return { complete: true };
            }
        );
    }

    async function markDisconnected(round, actor) {
        return serialize(
            async () => {
                if (
                    !round ||
                    round.game_key !== CarryTheFlame.MISSION_GAME_KEY ||
                    round.status !== 'active'
                ) {
                    return { marked: false };
                }

                const youthId =
                    positiveInteger(actor && actor.youthId);

                if (!youthId) {
                    return { marked: false };
                }

                const assignment =
                    await get(
                        database,
                        `SELECT *
                         FROM campfire_challenge_controller_assignments
                         WHERE round_id = ?
                           AND youth_id = ?
                           AND released_at IS NULL`,
                        [round.id, youthId]
                    );

                if (!assignment) {
                    return { marked: false };
                }

                const roundState =
                    await ensureRoundState(round);
                const row =
                    await teamRow(
                        round.id,
                        roundState.stage_number,
                        assignment.campfire_id
                    );

                if (!row || row.completed_at_ms !== null) {
                    return { marked: false };
                }

                const state =
                    parseState(row);
                const keeper =
                    state.keepers.find(
                        item => Number(item.assignment_id) === Number(assignment.id)
                    );

                if (!keeper) {
                    return { marked: false };
                }

                keeper.disconnected_at_ms =
                    Number(nowMs());

                await run(
                    database,
                    `UPDATE campfire_challenge_carry_flame_teams
                     SET state_json = ?, updated_at_ms = ?
                     WHERE round_id = ?
                       AND stage_number = ?
                       AND campfire_id = ?`,
                    [
                        JSON.stringify(state),
                        keeper.disconnected_at_ms,
                        round.id,
                        roundState.stage_number,
                        assignment.campfire_id
                    ]
                );

                return {
                    marked: true,
                    grace_expires_at_ms:
                        keeper.disconnected_at_ms +
                        CarryTheFlame.RECONNECT_GRACE_MS
                };
            }
        );
    }

    async function getResults(roundId) {
        const rows =
            await all(
                database,
                `SELECT
                    t.campfire_id,
                    g.name,
                    SUM(t.stage_score) AS total_score,
                    SUM(t.retry_count) AS total_retries,
                    SUM(COALESCE(t.elapsed_ms, 0)) AS total_elapsed_ms,
                    SUM(CASE WHEN t.completed_at_ms IS NOT NULL THEN 1 ELSE 0 END)
                        AS stages_completed
                 FROM campfire_challenge_carry_flame_teams t
                 JOIN small_groups g ON g.id = t.campfire_id
                 WHERE t.round_id = ?
                 GROUP BY t.campfire_id, g.name`,
                [roundId]
            );

        return CarryTheFlame.rankResults(rows);
    }

    async function getPublicState(round, snapshotTeams = []) {
        if (!round || round.game_key !== CarryTheFlame.MISSION_GAME_KEY) {
            return null;
        }

        let roundState =
            await ensureRoundState(round);

        await expireDisconnectedKeepers(round, roundState);
        roundState =
            await resolveIfNeeded(round, roundState);

        const stage =
            CarryTheFlame.getStage(roundState.stage_number);
        const rows =
            await all(
                database,
                `SELECT *
                 FROM campfire_challenge_carry_flame_teams
                 WHERE round_id = ? AND stage_number = ?
                 ORDER BY campfire_id`,
                [round.id, roundState.stage_number]
            );
        const byCampfire =
            new Map(
                rows.map(row => [Number(row.campfire_id), row])
            );
        const commandRows =
            await all(
                database,
                `SELECT
                    assignment_id,
                    MAX(command_sequence) AS last_command_sequence
                 FROM campfire_challenge_carry_flame_commands
                 WHERE round_id = ? AND stage_number = ?
                 GROUP BY assignment_id`,
                [round.id, roundState.stage_number]
            );
        const lastSequenceByAssignment =
            new Map(
                commandRows.map(
                    row => [
                        Number(row.assignment_id),
                        Number(row.last_command_sequence || 0)
                    ]
                )
            );
        const teams =
            (Array.isArray(snapshotTeams) ? snapshotTeams : [])
                .map(
                    team => {
                        const row =
                            byCampfire.get(Number(team.campfire_id));
                        const publicState =
                            row
                                ? parseState(row)
                                : null;

                        if (publicState) {
                            publicState.keepers.forEach(
                                keeper => {
                                    keeper.last_command_sequence =
                                        lastSequenceByAssignment.get(
                                            Number(keeper.assignment_id)
                                        ) || 0;
                                }
                            );
                        }

                        return {
                            campfire_id: Number(team.campfire_id),
                            name: team.name || 'Campfire',
                            challenge_score: Number(team.score || 0),
                            ready:
                                Number(team.controller_count || 0) >= 3 &&
                                Number(team.controller_count || 0) <= 5,
                            controller_count:
                                Number(team.controller_count || 0),
                            retry_count:
                                Number(row && row.retry_count || 0),
                            completed:
                                Boolean(row && row.completed_at_ms !== null),
                            completed_at_ms:
                                row && row.completed_at_ms !== null
                                    ? Number(row.completed_at_ms)
                                    : null,
                            stage_score:
                                Number(row && row.stage_score || 0),
                            state:
                                publicState
                        };
                    }
                );
        const currentTiming =
            timing(roundState);
        const results =
            roundState.phase === PHASE_COMPLETE ||
            (
                Number(roundState.stage_number) === 3 &&
                roundState.phase === PHASE_RESOLVED
            )
                ? await getResults(round.id)
                : [];

        return Object.freeze({
            mission_id: CarryTheFlame.MISSION_ID,
            game_key: CarryTheFlame.MISSION_GAME_KEY,
            title: CarryTheFlame.title,
            declaration: CarryTheFlame.canonicalDeclaration,
            phase: roundState.phase,
            stage_number: Number(roundState.stage_number),
            stage_total: 3,
            stage,
            timer: {
                duration_ms: CarryTheFlame.STAGE_DURATION_MS,
                elapsed_ms: currentTiming.elapsedMs,
                remaining_ms: currentTiming.remainingMs,
                started_at_ms:
                    roundState.stage_started_at_ms === null
                        ? null
                        : Number(roundState.stage_started_at_ms),
                paused: roundState.paused_at_ms !== null,
                expired: currentTiming.remainingMs <= 0
            },
            teams,
            all_campfires_completed:
                teams.length > 0 && teams.every(team => team.completed),
            can_start_stage:
                roundState.phase === PHASE_PREPARED,
            can_next_stage:
                roundState.phase === PHASE_RESOLVED &&
                Number(roundState.stage_number) < 3,
            can_complete_round:
                roundState.phase === PHASE_RESOLVED &&
                Number(roundState.stage_number) === 3,
            reconnect_grace_ms: CarryTheFlame.RECONNECT_GRACE_MS,
            results,
            generated_at_ms: Number(nowMs())
        });
    }

    return Object.freeze({
        getPublicState,
        startStage,
        move,
        action,
        pauseStage,
        resumeStage,
        resetCampfire,
        nextStage,
        completeMission,
        markDisconnected,
        getResults
    });
}

module.exports = Object.freeze({
    SCHEMA_SQL,
    PHASE_PREPARED,
    PHASE_ACTIVE,
    PHASE_RESOLVED,
    PHASE_COMPLETE,
    CarryTheFlameLiveError,
    ensureCarryTheFlameSchema,
    createCarryTheFlameLiveService
});
