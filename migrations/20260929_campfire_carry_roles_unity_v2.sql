-- Carry the Flame — Roles & Unity V2
-- Runtime startup performs the data-preserving table rebuild for legacy
-- CHECK constraints before this idempotent schema is applied.

BEGIN IMMEDIATE;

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

CREATE INDEX IF NOT EXISTS idx_carry_flame_variant_history_stage
ON campfire_challenge_carry_flame_variant_history (stage_number, id DESC);

COMMIT;
