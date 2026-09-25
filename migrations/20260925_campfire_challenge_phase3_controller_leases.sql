CREATE TABLE IF NOT EXISTS
    campfire_challenge_controller_leases (
        id INTEGER PRIMARY KEY AUTOINCREMENT,

        assignment_id INTEGER NOT NULL UNIQUE,
        challenge_id INTEGER NOT NULL,
        round_id INTEGER NOT NULL,

        youth_id INTEGER NOT NULL,
        user_id INTEGER,

        device_id TEXT NOT NULL
            CHECK (
                length(trim(device_id))
                BETWEEN 16 AND 128
            ),

        token_hash TEXT NOT NULL
            CHECK (
                length(token_hash) = 64
            ),

        generation INTEGER NOT NULL DEFAULT 1
            CHECK (
                generation >= 1
            ),

        acquired_at_ms INTEGER NOT NULL,
        last_seen_at_ms INTEGER NOT NULL,
        expires_at_ms INTEGER NOT NULL,

        released_at_ms INTEGER,
        released_by_user_id INTEGER,

        release_reason TEXT
            CHECK (
                release_reason IS NULL
                OR length(release_reason)
                    BETWEEN 1 AND 64
            ),

        FOREIGN KEY (assignment_id)
            REFERENCES
                campfire_challenge_controller_assignments(id)
            ON DELETE CASCADE,

        FOREIGN KEY (challenge_id)
            REFERENCES campfire_challenges(id)
            ON DELETE CASCADE,

        FOREIGN KEY (round_id)
            REFERENCES campfire_challenge_rounds(id)
            ON DELETE CASCADE,

        FOREIGN KEY (youth_id)
            REFERENCES youth(id),

        FOREIGN KEY (user_id)
            REFERENCES users(id),

        FOREIGN KEY (released_by_user_id)
            REFERENCES users(id)
    );

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_controller_leases_round
ON campfire_challenge_controller_leases (
    challenge_id,
    round_id
);

CREATE INDEX IF NOT EXISTS
    idx_campfire_challenge_controller_leases_expiry
ON campfire_challenge_controller_leases (
    expires_at_ms,
    released_at_ms
);
