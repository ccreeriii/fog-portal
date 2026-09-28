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

-- Stage 1 shared-world cooperation telemetry. This is intentionally
-- discrete-event only; movement frames never write here.
CREATE TABLE IF NOT EXISTS
    campfire_challenge_carry_flame_contributions (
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
        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,
        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id),
        FOREIGN KEY (assignment_id)
            REFERENCES campfire_challenge_controller_assignments(id),
        FOREIGN KEY (target_assignment_id)
            REFERENCES campfire_challenge_controller_assignments(id),
        FOREIGN KEY (target_campfire_id)
            REFERENCES small_groups(id)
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

CREATE INDEX IF NOT EXISTS
    idx_carry_flame_contributions_round_stage
ON campfire_challenge_carry_flame_contributions (
    round_id,
    stage_number,
    event_type
);

CREATE INDEX IF NOT EXISTS
    idx_carry_flame_contributions_assignment
ON campfire_challenge_carry_flame_contributions (
    assignment_id,
    youth_id,
    event_type
);

-- A later five-stage milestone must rebuild the two existing CHECK-constrained
-- stage_number tables from BETWEEN 1 AND 3 to BETWEEN 1 AND 5 in a verified,
-- backed-up migration. Stage 1 does not require that risky rebuild.
