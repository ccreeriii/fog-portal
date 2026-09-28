-- Carry the Flame five-stage records and reusable Campfire-game badge foundation.
--
-- Deployment order for an existing installation:
--   1. Take and verify a database backup.
--   2. Start the updated application once. ensureCarryTheFlameSchema() invokes
--      migrateCarryTheFlameToFiveStages(), which transactionally rebuilds the
--      two SQLite CHECK-constrained 1–3 tables as 1–5 tables and validates FKs.
--   3. This restart-safe SQL is then ensured by the same startup path.
--
-- Do not apply a blind ALTER to the old CHECK constraint.

CREATE TABLE IF NOT EXISTS campfire_challenge_carry_flame_stage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_key TEXT NOT NULL UNIQUE,
    round_id INTEGER NOT NULL,
    stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 5),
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
