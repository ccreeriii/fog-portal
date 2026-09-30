'use strict';

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const test =
    require('node:test');

const sqlite3 =
    require('sqlite3').verbose();

const {
    ensureCampfireChallengeLobbySchema
} =
    require(
        '../lib/campfire-challenge-lobby'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const read =
    relative =>
        fs.readFileSync(
            path.join(
                ROOT,
                relative
            ),
            'utf8'
        );

const lobbyService =
    read(
        'lib/campfire-challenge-lobby.js'
    );

const server =
    read(
        'server.js'
    );

const ui =
    read(
        'public/js/campfire-challenge.js'
    );

const css =
    read(
        'public/css/campfire-challenge.css'
    );

const immersive =
    read(
        'public/css/campfire-challenge-immersive.css'
    );

const html =
    read(
        'public/index.html'
    );

const sw =
    read(
        'public/sw.js'
    );

const groups =
    read(
        'public/js/groups-campfire-refinement.js'
    );

function run(db, sql) {
    return new Promise(
        (resolve, reject) => {
            db.run(
                sql,
                error => {
                    if (error) reject(error);
                    else resolve();
                }
            );
        }
    );
}

function all(db, sql) {
    return new Promise(
        (resolve, reject) => {
            db.all(
                sql,
                (error, rows) => {
                    if (error) reject(error);
                    else resolve(rows || []);
                }
            );
        }
    );
}

function close(db) {
    return new Promise(
        (resolve, reject) => {
            db.close(
                error => {
                    if (error) reject(error);
                    else resolve();
                }
            );
        }
    );
}

test(
    'existing lobby-message schemas gain reactions safely',
    async () => {
        const db =
            new sqlite3.Database(
                ':memory:'
            );

        try {
            await run(
                db,
                `CREATE TABLE
                    campfire_challenge_lobby_messages (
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
                    )`
            );

            await ensureCampfireChallengeLobbySchema(
                db
            );

            const columns =
                await all(
                    db,
                    `PRAGMA table_info(
                        campfire_challenge_lobby_messages
                    )`
                );

            const reactions =
                columns.find(
                    column =>
                        column.name ===
                        'reactions'
                );

            assert.ok(
                reactions
            );

            assert.match(
                String(
                    reactions.dflt_value
                ),
                /\{\}/
            );
        } finally {
            await close(db);
        }
    }
);

test(
    'Challenge snapshots expose avatar and reactions',
    () => {
        assert.match(
            lobbyService,
            /m\.reactions/
        );

        assert.match(
            lobbyService,
            /y\.profile_picture\s+AS\s+profile_picture/
        );
    }
);

test(
    'reaction backend is Challenge scoped and blocks deleted messages',
    () => {
        assert.match(
            lobbyService,
            /async function toggleReaction/
        );

        assert.match(
            lobbyService,
            /challenge_id = \?/
        );

        assert.match(
            lobbyService,
            /Deleted messages cannot receive reactions\./
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/messages\/:messageId\/reactions/
        );
    }
);

test(
    'Challenge uses the same runtime reaction set as Groups chat',
    () => {
        const vm =
            require(
                'node:vm'
            );

        const groupMatch =
            groups.match(
                /const CHAT_REACTIONS\s*=\s*(\[[\s\S]*?\])\s*;/
            );

        const backendMatch =
            lobbyService.match(
                /const CAMPFIRE_CHALLENGE_CHAT_REACTIONS\s*=\s*new Set\(\s*(\[[\s\S]*?\])\s*\)/
            );

        const frontendMatch =
            ui.match(
                /const CAMPFIRE_CHALLENGE_CHAT_REACTIONS\s*=\s*Object\.freeze\(\s*(\[[\s\S]*?\])\s*\)/
            );

        assert.ok(
            groupMatch,
            'Groups reaction array missing'
        );

        assert.ok(
            backendMatch,
            'Challenge backend reaction array missing'
        );

        assert.ok(
            frontendMatch,
            'Challenge frontend reaction array missing'
        );

        const groupSet =
            Array.from(
                vm.runInNewContext(
                    groupMatch[1]
                )
            );

        const backendSet =
            Array.from(
                vm.runInNewContext(
                    backendMatch[1]
                )
            );

        const frontendSet =
            Array.from(
                vm.runInNewContext(
                    frontendMatch[1]
                )
            );

        assert.deepEqual(
            backendSet,
            groupSet
        );

        assert.deepEqual(
            frontendSet,
            groupSet
        );

        assert.deepEqual(
            groupSet,
            [
                '❤️',
                '👍',
                '😂',
                '🙏',
                '🔥'
            ]
        );
    }
);

test(
    'Challenge reaction HTTP route uses the established lobby auth actor',
    () => {
        assert.match(
            server,
            /campfireChallengeLobby\s*\.\s*toggleReaction\s*\(\s*req\.params\.id\s*,\s*req\.auth\s*,\s*req\.params\.messageId\s*,/s
        );
    }
);

test(
    'Challenge chat renders profile avatars and reaction counters',
    () => {
        assert.match(
            ui,
            /createLobbyMessageAvatar/
        );

        assert.match(
            ui,
            /profile_picture/
        );

        assert.match(
            ui,
            /campfire-challenge-reaction-chip/
        );

        assert.match(
            ui,
            /campfire-challenge-reaction-picker/
        );

        assert.match(
            css,
            /campfire-challenge-chat-avatar/
        );

        assert.match(
            css,
            /campfire-challenge-reaction-summary/
        );
    }
);

test(
    'approved compact footer V4 is included',
    () => {
        assert.match(
            immersive,
            /CAMPFIRE_CHALLENGE_COMPACT_FOOTER_V4/
        );

        assert.match(
            immersive,
            /#campfireChallengeLeave[\s\S]*?white-space:\s*nowrap\s*!important/
        );
    }
);

test(
    'new asset and SW generations are published',
    () => {
        assert.match(
            html,
            /campfire-challenge\.css\?v=5/
        );

        assert.match(
            html,
            /campfire-challenge\.js\?v=8/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.css\?v=4/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.js\?v=6/
        );

        assert.match(
            sw,
            /fog-portal-v115/
        );
    }
);
