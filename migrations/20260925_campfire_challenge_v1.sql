ALTER TABLE small_groups
ADD COLUMN games_enabled INTEGER NOT NULL DEFAULT 0
    CHECK (games_enabled IN (0, 1));

CREATE TABLE campfire_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL
        CHECK (length(trim(title)) BETWEEN 3 AND 120),
    status TEXT NOT NULL DEFAULT 'setup'
        CHECK (length(trim(status)) BETWEEN 1 AND 32),
    created_by_user_id INTEGER NOT NULL,
    created_by_youth_id INTEGER,
    host_user_id INTEGER NOT NULL,
    host_youth_id INTEGER,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (created_by_user_id) REFERENCES users(id),
    FOREIGN KEY (created_by_youth_id) REFERENCES youth(id),
    FOREIGN KEY (host_user_id) REFERENCES users(id),
    FOREIGN KEY (host_youth_id) REFERENCES youth(id)
);

CREATE TABLE campfire_challenge_teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    challenge_id INTEGER NOT NULL,
    campfire_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (challenge_id, campfire_id),
    FOREIGN KEY (challenge_id) REFERENCES campfire_challenges(id) ON DELETE CASCADE,
    FOREIGN KEY (campfire_id) REFERENCES small_groups(id)
);

CREATE INDEX idx_campfire_challenges_status_updated
    ON campfire_challenges (status, updated_at DESC, id DESC);

CREATE INDEX idx_campfire_challenge_teams_campfire
    ON campfire_challenge_teams (campfire_id, challenge_id);
