CREATE TABLE IF NOT EXISTS campfire_challenge_rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL,

    round_number INTEGER NOT NULL
        CHECK (round_number > 0),

    game_key TEXT NOT NULL
        CHECK (
            length(trim(game_key))
            BETWEEN 1 AND 64
        ),

    status TEXT NOT NULL DEFAULT 'setup'
        CHECK (
            status IN (
                'setup',
                'active',
                'paused',
                'completed',
                'cancelled'
            )
        ),

    duration_ms INTEGER
        CHECK (
            duration_ms IS NULL
            OR duration_ms BETWEEN 1000 AND 3600000
        ),

    started_at_ms INTEGER,
    paused_at_ms INTEGER,

    accumulated_pause_ms INTEGER NOT NULL DEFAULT 0
        CHECK (accumulated_pause_ms >= 0),

    completed_at_ms INTEGER,

    created_by_user_id INTEGER NOT NULL,

    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,

    UNIQUE (
        challenge_id,
        round_number
    ),

    FOREIGN KEY (challenge_id)
        REFERENCES campfire_challenges(id)
        ON DELETE CASCADE,

    FOREIGN KEY (created_by_user_id)
        REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_rounds_challenge
ON campfire_challenge_rounds (
    challenge_id,
    round_number DESC
);

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_rounds_status
ON campfire_challenge_rounds (
    status,
    challenge_id
);


CREATE TABLE IF NOT EXISTS
    campfire_challenge_controller_assignments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        challenge_id INTEGER NOT NULL,
        round_id INTEGER NOT NULL,
        campfire_id INTEGER NOT NULL,

        participant_id INTEGER NOT NULL,
        youth_id INTEGER NOT NULL,
        user_id INTEGER,

        slot_number INTEGER NOT NULL
            CHECK (
                slot_number BETWEEN 1 AND 5
            ),

        assigned_by_user_id INTEGER NOT NULL,
        assigned_at TEXT NOT NULL,

        released_at TEXT,
        last_seen_at_ms INTEGER,

        FOREIGN KEY (challenge_id)
            REFERENCES campfire_challenges(id)
            ON DELETE CASCADE,

        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,

        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id),

        FOREIGN KEY (participant_id)
            REFERENCES campfire_challenge_participants(id),

        FOREIGN KEY (youth_id)
            REFERENCES youth(id),

        FOREIGN KEY (user_id)
            REFERENCES users(id),

        FOREIGN KEY (assigned_by_user_id)
            REFERENCES users(id)
    );

CREATE UNIQUE INDEX IF NOT EXISTS
    idx_campfire_challenge_controller_active_youth
ON campfire_challenge_controller_assignments (
    round_id,
    youth_id
)
WHERE released_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS
    idx_campfire_challenge_controller_active_slot
ON campfire_challenge_controller_assignments (
    round_id,
    campfire_id,
    slot_number
)
WHERE released_at IS NULL;

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_controller_team
ON campfire_challenge_controller_assignments (
    round_id,
    campfire_id,
    released_at
);


CREATE TABLE IF NOT EXISTS
    campfire_challenge_team_scores (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        challenge_id INTEGER NOT NULL,
        round_id INTEGER NOT NULL,
        campfire_id INTEGER NOT NULL,

        score INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL DEFAULT 0
            CHECK (version >= 0),

        updated_at TEXT NOT NULL,

        UNIQUE (
            round_id,
            campfire_id
        ),

        FOREIGN KEY (challenge_id)
            REFERENCES campfire_challenges(id)
            ON DELETE CASCADE,

        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,

        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id)
    );

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_team_scores_challenge
ON campfire_challenge_team_scores (
    challenge_id,
    round_id,
    campfire_id
);


CREATE TABLE IF NOT EXISTS
    campfire_challenge_score_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        challenge_id INTEGER NOT NULL,
        round_id INTEGER NOT NULL,
        campfire_id INTEGER NOT NULL,

        controller_assignment_id INTEGER,

        actor_user_id INTEGER,
        actor_youth_id INTEGER,

        event_key TEXT NOT NULL
            CHECK (
                length(trim(event_key))
                BETWEEN 1 AND 120
            ),

        event_type TEXT NOT NULL
            CHECK (
                event_type IN (
                    'controller',
                    'host_adjustment',
                    'system'
                )
            ),

        delta INTEGER NOT NULL
            CHECK (
                delta BETWEEN -1000000 AND 1000000
            ),

        resulting_score INTEGER NOT NULL,

        reason TEXT,

        created_at_ms INTEGER NOT NULL,
        created_at TEXT NOT NULL,

        UNIQUE (
            round_id,
            event_key
        ),

        FOREIGN KEY (challenge_id)
            REFERENCES campfire_challenges(id)
            ON DELETE CASCADE,

        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,

        FOREIGN KEY (campfire_id)
            REFERENCES small_groups(id),

        FOREIGN KEY (controller_assignment_id)
            REFERENCES campfire_challenge_controller_assignments(id),

        FOREIGN KEY (actor_user_id)
            REFERENCES users(id),

        FOREIGN KEY (actor_youth_id)
            REFERENCES youth(id)
    );

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_score_events_round
ON campfire_challenge_score_events (
    round_id,
    id
);

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_score_events_team
ON campfire_challenge_score_events (
    round_id,
    campfire_id,
    id
);
