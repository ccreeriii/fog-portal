CREATE TABLE IF NOT EXISTS campfire_challenge_participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL,
    youth_id INTEGER NOT NULL,
    user_id INTEGER,
    campfire_id INTEGER NOT NULL,
    joined_at TEXT NOT NULL,
    last_seen_at_ms INTEGER NOT NULL,
    ready INTEGER NOT NULL DEFAULT 0
        CHECK (ready IN (0, 1)),
    ready_at TEXT,
    left_at TEXT,
    UNIQUE (challenge_id, youth_id),
    FOREIGN KEY (challenge_id)
        REFERENCES campfire_challenges(id)
        ON DELETE CASCADE,
    FOREIGN KEY (youth_id)
        REFERENCES youth(id),
    FOREIGN KEY (user_id)
        REFERENCES users(id),
    FOREIGN KEY (campfire_id)
        REFERENCES small_groups(id)
);

CREATE INDEX IF NOT EXISTS idx_campfire_challenge_participants_active
    ON campfire_challenge_participants (
        challenge_id,
        left_at,
        campfire_id,
        youth_id
    );

CREATE INDEX IF NOT EXISTS idx_campfire_challenge_participants_youth
    ON campfire_challenge_participants (
        youth_id,
        challenge_id
    );

CREATE TABLE IF NOT EXISTS campfire_challenge_lobby_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL,
    youth_id INTEGER,
    user_id INTEGER,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT,
    deleted_at TEXT,
    deleted_by_user_id INTEGER,
    deletion_kind TEXT
        CHECK (
            deletion_kind IS NULL
            OR deletion_kind IN ('author', 'moderator')
        ),
    FOREIGN KEY (challenge_id)
        REFERENCES campfire_challenges(id)
        ON DELETE CASCADE,
    FOREIGN KEY (youth_id)
        REFERENCES youth(id),
    FOREIGN KEY (user_id)
        REFERENCES users(id),
    FOREIGN KEY (deleted_by_user_id)
        REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_campfire_challenge_lobby_messages_thread
    ON campfire_challenge_lobby_messages (
        challenge_id,
        id
    );
