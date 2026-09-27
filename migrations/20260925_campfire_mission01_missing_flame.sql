CREATE TABLE IF NOT EXISTS
    campfire_challenge_missing_flame_state (
        round_id INTEGER PRIMARY KEY,

        question_index INTEGER NOT NULL
            DEFAULT 0
            CHECK (
                question_index BETWEEN 0 AND 9
            ),

        variant_seed TEXT NOT NULL
            CHECK (
                length(variant_seed) = 64
            ),

        pulse_started_at_ms INTEGER NOT NULL
            CHECK (
                pulse_started_at_ms >= 0
            ),

        revealed_at_ms INTEGER
            CHECK (
                revealed_at_ms IS NULL
                OR revealed_at_ms >= 0
            ),

        created_at_ms INTEGER NOT NULL
            CHECK (
                created_at_ms >= 0
            ),

        updated_at_ms INTEGER NOT NULL
            CHECK (
                updated_at_ms >= 0
            ),

        FOREIGN KEY (
            round_id
        )
        REFERENCES
            campfire_challenge_rounds (
                id
            )
        ON DELETE CASCADE
    );

CREATE TABLE IF NOT EXISTS
    campfire_challenge_missing_flame_answers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        round_id INTEGER NOT NULL,

        question_index INTEGER NOT NULL
            CHECK (
                question_index BETWEEN 0 AND 9
            ),

        campfire_id INTEGER NOT NULL,

        assignment_id INTEGER NOT NULL,

        youth_id INTEGER NOT NULL,

        choice_index INTEGER NOT NULL
            CHECK (
                choice_index >= 0
            ),

        correct INTEGER NOT NULL
            CHECK (
                correct IN (
                    0,
                    1
                )
            ),

        points_awarded INTEGER NOT NULL
            CHECK (
                points_awarded >= 0
            ),

        submitted_at_ms INTEGER NOT NULL
            CHECK (
                submitted_at_ms >= 0
            ),

        FOREIGN KEY (
            round_id
        )
        REFERENCES
            campfire_challenge_rounds (
                id
            )
        ON DELETE CASCADE,

        FOREIGN KEY (
            campfire_id
        )
        REFERENCES
            small_groups (
                id
            ),

        FOREIGN KEY (
            assignment_id
        )
        REFERENCES
            campfire_challenge_controller_assignments (
                id
            ),

        FOREIGN KEY (
            youth_id
        )
        REFERENCES
            youth (
                id
            ),

        UNIQUE (
            round_id,
            question_index,
            campfire_id
        )
    );

CREATE INDEX IF NOT EXISTS
    idx_missing_flame_answers_round_question
ON
    campfire_challenge_missing_flame_answers (
        round_id,
        question_index,
        campfire_id
    );
