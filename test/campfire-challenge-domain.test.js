'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();

const {
    CampfireChallengeError,
    ensureCampfireChallengeSchema,
    createCampfireChallengeService
} = require('../lib/campfire-challenge');

const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(
    path.join(root, 'migrations', '20260925_campfire_challenge_v1.sql'),
    'utf8'
);

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function callback(error) {
            if (error) return reject(error);
            return resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => error ? reject(error) : resolve(row));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows));
    });
}

function execute(database, sql) {
    return new Promise((resolve, reject) => {
        database.exec(sql, error => error ? reject(error) : resolve());
    });
}

function close(database) {
    return new Promise((resolve, reject) => {
        database.close(error => error ? reject(error) : resolve());
    });
}

async function createPreFeatureSchema(database) {
    await execute(database, `
        CREATE TABLE youth (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT
        );
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT,
            youth_id INTEGER
        );
        CREATE TABLE small_groups (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT,
            leader_id INTEGER,
            meeting_schedule TEXT,
            venue TEXT,
            created_at TEXT,
            privacy_level TEXT DEFAULT 'Open',
            points INTEGER DEFAULT 20,
            logo TEXT,
            group_type TEXT DEFAULT 'campfire'
        );
        CREATE TABLE small_group_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER,
            youth_id INTEGER,
            joined_at TEXT,
            status TEXT DEFAULT 'Approved',
            role TEXT DEFAULT 'Member',
            UNIQUE(group_id, youth_id)
        );
    `);
}

async function createFixture() {
    const database = new sqlite3.Database(':memory:');
    await createPreFeatureSchema(database);
    await ensureCampfireChallengeSchema(database);
    await run(database, 'INSERT INTO youth (id, name) VALUES (1, ?)', ['Challenge Manager']);
    await run(database, 'INSERT INTO users (id, username, youth_id) VALUES (1, ?, 1)', ['manager@invalid.test']);
    for (let id = 1; id <= 6; id += 1) {
        await run(
            database,
            `INSERT INTO small_groups
                (id, name, leader_id, group_type, games_enabled, created_at)
             VALUES (?, ?, 1, 'campfire', 1, '2026-09-25 10:00:00')`,
            [id, `Eligible Campfire ${id}`]
        );
        await run(
            database,
            `INSERT INTO small_group_members
                (group_id, youth_id, joined_at, status, role)
             VALUES (?, 1, '2026-09-25 10:00:00', 'Approved', 'Member')`,
            [id]
        );
    }
    await run(
        database,
        `INSERT INTO small_groups
            (id, name, leader_id, group_type, games_enabled, created_at)
         VALUES (7, 'Disabled Campfire', 1, 'campfire', 0, '2026-09-25 10:00:00')`
    );
    await run(
        database,
        `INSERT INTO small_groups
            (id, name, leader_id, group_type, games_enabled, created_at)
         VALUES (8, 'Fire Circle', 1, 'fire_circle', 0, '2026-09-25 10:00:00')`
    );

    return {
        database,
        service: createCampfireChallengeService({
            database,
            now: () => '2026-09-25 12:00:00'
        }),
        actor: { userId: 1, youthId: 1 }
    };
}

async function rejectsWithCode(promise, code) {
    await assert.rejects(
        promise,
        error => error instanceof CampfireChallengeError && error.code === code
    );
}

test('migration upgrades the representative live group shape with default-off constraints', async () => {
    const database = new sqlite3.Database(':memory:');
    try {
        await createPreFeatureSchema(database);
        await run(
            database,
            `INSERT INTO small_groups (name, group_type, created_at)
             VALUES ('Existing Campfire', 'campfire', '2026-09-25')`
        );
        await execute(database, migration);

        const group = await get(database, 'SELECT games_enabled FROM small_groups WHERE id = 1');
        assert.equal(group.games_enabled, 0);
        await assert.rejects(
            run(database, 'UPDATE small_groups SET games_enabled = 2 WHERE id = 1'),
            /CHECK constraint failed/
        );

        const tables = await all(
            database,
            `SELECT name FROM sqlite_master
              WHERE type = 'table' AND name LIKE 'campfire_challenge%'
              ORDER BY name`
        );
        assert.deepEqual(
            tables.map(row => row.name),
            ['campfire_challenge_teams', 'campfire_challenges']
        );

        const indexes = await all(
            database,
            `SELECT name FROM sqlite_master
              WHERE type = 'index' AND name LIKE 'idx_campfire_challenge%'
              ORDER BY name`
        );
        assert.deepEqual(indexes.map(row => row.name), [
            'idx_campfire_challenge_teams_campfire',
            'idx_campfire_challenges_status_updated'
        ]);

        await ensureCampfireChallengeSchema(database);
        await ensureCampfireChallengeSchema(database);
    } finally {
        await close(database);
    }
});

test('Campfire Games eligibility defaults off and rejects Fire Circles and invalid values', async () => {
    const { database, service } = await createFixture();
    try {
        assert.equal((await get(database, 'SELECT games_enabled FROM small_groups WHERE id = 7')).games_enabled, 0);
        assert.deepEqual(await service.setCampfireGamesEnabled(7, 1), { id: 7, games_enabled: 1 });
        assert.equal((await get(database, 'SELECT games_enabled FROM small_groups WHERE id = 7')).games_enabled, 1);
        assert.deepEqual(await service.setCampfireGamesEnabled(7, 0), { id: 7, games_enabled: 0 });
        await rejectsWithCode(service.setCampfireGamesEnabled(7, true), 'INVALID_GAMES_ENABLED');
        await rejectsWithCode(service.setCampfireGamesEnabled(8, 1), 'FIRE_CIRCLE_GAMES_FORBIDDEN');
        assert.equal((await get(database, 'SELECT games_enabled FROM small_groups WHERE id = 8')).games_enabled, 0);
    } finally {
        await close(database);
    }
});

test('Challenge creation accepts exactly 2 through 5 eligible Campfires without copying membership', async () => {
    const { database, service, actor } = await createFixture();
    try {
        const membershipBefore = (await get(database, 'SELECT COUNT(*) AS count FROM small_group_members')).count;
        for (let count = 2; count <= 5; count += 1) {
            const challenge = await service.createChallenge(
                {
                    title: `Challenge with ${count} Campfires`,
                    campfire_ids: Array.from({ length: count }, (_, index) => index + 1)
                },
                actor
            );
            assert.equal(challenge.status, 'setup');
            assert.equal(challenge.teams.length, count);
            assert.equal(challenge.created_by_user_id, actor.userId);
        }
        const membershipAfter = (await get(database, 'SELECT COUNT(*) AS count FROM small_group_members')).count;
        assert.equal(membershipAfter, membershipBefore);
    } finally {
        await close(database);
    }
});

test('Challenge creation rejects invalid counts, duplicates, disabled groups, Fire Circles, and missing groups', async () => {
    const { database, service, actor } = await createFixture();
    try {
        await rejectsWithCode(
            service.createChallenge({ title: 'One Team', campfire_ids: [1] }, actor),
            'TOO_FEW_CAMPFIRES'
        );
        await rejectsWithCode(
            service.createChallenge({ title: 'Six Teams', campfire_ids: [1, 2, 3, 4, 5, 6] }, actor),
            'TOO_MANY_CAMPFIRES'
        );
        await rejectsWithCode(
            service.createChallenge({ title: 'Duplicates', campfire_ids: [1, 1] }, actor),
            'DUPLICATE_CAMPFIRE'
        );
        await rejectsWithCode(
            service.createChallenge({ title: 'Disabled', campfire_ids: [1, 7] }, actor),
            'CAMPFIRE_GAMES_DISABLED'
        );
        await rejectsWithCode(
            service.createChallenge({ title: 'Fire Circle', campfire_ids: [1, 8] }, actor),
            'GROUP_IS_NOT_CAMPFIRE'
        );
        await rejectsWithCode(
            service.createChallenge({ title: 'Missing', campfire_ids: [1, 999] }, actor),
            'CAMPFIRE_NOT_FOUND'
        );
        assert.equal((await get(database, 'SELECT COUNT(*) AS count FROM campfire_challenges')).count, 0);
    } finally {
        await close(database);
    }
});

test('Challenge and team creation rolls back atomically and UNIQUE protection remains active', async () => {
    const { database, service, actor } = await createFixture();
    try {
        await execute(database, `
            CREATE TRIGGER fail_selected_team
            BEFORE INSERT ON campfire_challenge_teams
            WHEN NEW.campfire_id = 3
            BEGIN
                SELECT RAISE(ABORT, 'synthetic team failure');
            END;
        `);
        await assert.rejects(
            service.createChallenge({ title: 'Atomic Failure', campfire_ids: [1, 3] }, actor),
            /synthetic team failure/
        );
        assert.equal((await get(database, 'SELECT COUNT(*) AS count FROM campfire_challenges')).count, 0);
        assert.equal((await get(database, 'SELECT COUNT(*) AS count FROM campfire_challenge_teams')).count, 0);

        await execute(database, 'DROP TRIGGER fail_selected_team');
        const challenge = await service.createChallenge(
            { title: 'Unique Team Test', campfire_ids: [1, 2] },
            actor
        );
        await assert.rejects(
            run(
                database,
                `INSERT INTO campfire_challenge_teams
                    (challenge_id, campfire_id, created_at)
                 VALUES (?, 1, '2026-09-25 12:01:00')`,
                [challenge.id]
            ),
            /UNIQUE constraint failed/
        );
    } finally {
        await close(database);
    }
});

test('setup Challenge editing is transactional and non-setup states are not editable', async () => {
    const { database, service, actor } = await createFixture();
    try {
        const challenge = await service.createChallenge(
            { title: 'Original Setup', campfire_ids: [1, 2] },
            actor
        );
        await rejectsWithCode(
            service.updateChallenge(challenge.id, {
                title: 'Invalid Replacement',
                campfire_ids: [2, 7]
            }),
            'CAMPFIRE_GAMES_DISABLED'
        );
        const unchanged = await service.getChallenge(challenge.id);
        assert.equal(unchanged.title, 'Original Setup');
        assert.deepEqual(unchanged.teams.map(team => team.campfire_id), [1, 2]);

        const updated = await service.updateChallenge(challenge.id, {
            title: 'Updated Setup',
            campfire_ids: [2, 3, 4]
        });
        assert.equal(updated.title, 'Updated Setup');
        assert.deepEqual(updated.teams.map(team => team.campfire_id), [2, 3, 4]);

        await run(database, "UPDATE campfire_challenges SET status = 'live' WHERE id = ?", [challenge.id]);
        await rejectsWithCode(
            service.updateChallenge(challenge.id, {
                title: 'Must Not Change',
                campfire_ids: [1, 2]
            }),
            'CHALLENGE_NOT_EDITABLE'
        );
    } finally {
        await close(database);
    }
});
