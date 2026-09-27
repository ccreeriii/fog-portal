'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();
const {
    CampfireChallengeError,
    ensureCampfireChallengeSchema,
    createCampfireChallengeService
} = require('../lib/campfire-challenge');
const {
    ensureCampfireChallengeLobbySchema,
    createCampfireChallengeLobbyService
} = require('../lib/campfire-challenge-lobby');
const {
    CampfireChallengeEngineError,
    ensureCampfireChallengeEngineSchema,
    createCampfireChallengeEngineService
} = require('../lib/campfire-challenge-engine');
const {
    ensureCampfireChallengeDeviceLeaseSchema
} = require('../lib/campfire-challenge-device-lease');

function exec(database, sql) {
    return new Promise((resolve, reject) => {
        database.exec(sql, error => error ? reject(error) : resolve());
    });
}

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(sql, params, function callback(error) {
            if (error) return reject(error);
            resolve({ lastID: this.lastID, changes: this.changes });
        });
    });
}

function get(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.get(sql, params, (error, row) => error ? reject(error) : resolve(row || null));
    });
}

function all(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => error ? reject(error) : resolve(rows || []));
    });
}

function close(database) {
    return new Promise((resolve, reject) => {
        database.close(error => error ? reject(error) : resolve());
    });
}

test('3-Campfire lobby aborts authoritatively and a 2-Campfire lobby opens immediately',
    { concurrency: false }, async (t) => {
        const database = new sqlite3.Database(':memory:');
        t.after(() => close(database));

        await exec(database, `
            CREATE TABLE youth (
                id INTEGER PRIMARY KEY,
                name TEXT,
                profile_picture TEXT
            );
            CREATE TABLE users (
                id INTEGER PRIMARY KEY,
                username TEXT,
                youth_id INTEGER
            );
            CREATE TABLE small_groups (
                id INTEGER PRIMARY KEY,
                name TEXT,
                leader_id INTEGER,
                group_type TEXT,
                logo TEXT,
                created_at TEXT
            );
            CREATE TABLE small_group_members (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                group_id INTEGER,
                youth_id INTEGER,
                joined_at TEXT,
                status TEXT,
                role TEXT,
                UNIQUE (group_id, youth_id)
            );
            CREATE TABLE point_transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                youth_id INTEGER,
                amount INTEGER
            );
            CREATE TABLE game_score_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                youth_id INTEGER,
                score REAL
            );
        `);
        await ensureCampfireChallengeSchema(database);
        await ensureCampfireChallengeLobbySchema(database);
        await ensureCampfireChallengeEngineSchema(database);
        await ensureCampfireChallengeDeviceLeaseSchema(database);

        await run(database, "INSERT INTO youth (id, name) VALUES (1, 'Host'), (2, 'Controller')");
        await run(database, "INSERT INTO users (id, username, youth_id) VALUES (1, 'host', 1), (2, 'controller', 2)");
        for (let id = 1; id <= 3; id += 1) {
            await run(
                database,
                `INSERT INTO small_groups
                    (id, name, leader_id, group_type, games_enabled, created_at)
                 VALUES (?, ?, 1, 'campfire', 1, '2026-09-26 09:00:00')`,
                [id, `Abort Campfire ${id}`]
            );
        }
        await run(
            database,
            `INSERT INTO small_group_members
                (group_id, youth_id, joined_at, status, role)
             VALUES
                (1, 1, '2026-09-26 09:00:00', 'Approved', 'Owner'),
                (1, 2, '2026-09-26 09:00:00', 'Approved', 'Member')`
        );
        await run(database, 'INSERT INTO point_transactions (youth_id, amount) VALUES (2, 25)');
        await run(database, 'INSERT INTO game_score_logs (youth_id, score) VALUES (2, 99)');

        let timestampMs = 1_800_000_000_000;
        const now = () => new Date(timestampMs).toISOString();
        const nowMs = () => timestampMs;
        const actor = { userId: 1, youthId: 1 };
        const challengeService = createCampfireChallengeService({ database, now, nowMs });
        const lobbyService = createCampfireChallengeLobbyService({ database, now, nowMs });
        const engineService = createCampfireChallengeEngineService({ database, now, nowMs });

        const membershipsBefore = await all(
            database,
            `SELECT group_id, youth_id, joined_at, status, role
             FROM small_group_members ORDER BY id`
        );
        const ledgersBefore = {
            life: await get(database, 'SELECT COUNT(*) count, SUM(amount) total FROM point_transactions'),
            game: await get(database, 'SELECT COUNT(*) count, SUM(score) total FROM game_score_logs')
        };

        const oldChallenge = await challengeService.createChallenge({
            title: 'Three Campfire Event',
            campfire_ids: [1, 2, 3]
        }, actor);
        await lobbyService.openLobby(oldChallenge.id, actor);
        const participant = await run(
            database,
            `INSERT INTO campfire_challenge_participants
                (challenge_id, youth_id, user_id, campfire_id, joined_at,
                 last_seen_at_ms, ready, ready_at)
             VALUES (?, 2, 2, 1, ?, ?, 1, ?)`,
            [oldChallenge.id, now(), nowMs(), now()]
        );
        const prepared = await engineService.createRound(oldChallenge.id, {
            game_key: 'event-readiness-probe',
            duration_ms: 60000
        }, actor);
        const roundId = prepared.round.id;
        await run(
            database,
            `UPDATE campfire_challenge_rounds
             SET status = 'active', started_at_ms = ? WHERE id = ?`,
            [nowMs(), roundId]
        );
        const assignment = await run(
            database,
            `INSERT INTO campfire_challenge_controller_assignments
                (challenge_id, round_id, campfire_id, participant_id, youth_id,
                 user_id, slot_number, assigned_by_user_id, assigned_at, last_seen_at_ms)
             VALUES (?, ?, 1, ?, 2, 2, 1, 1, ?, ?)`,
            [oldChallenge.id, roundId, participant.lastID, now(), nowMs()]
        );
        await run(
            database,
            `INSERT INTO campfire_challenge_controller_leases
                (assignment_id, challenge_id, round_id, youth_id, user_id,
                 device_id, token_hash, acquired_at_ms, last_seen_at_ms, expires_at_ms)
             VALUES (?, ?, ?, 2, 2, 'event-device-0001', ?, ?, ?, ?)`,
            [assignment.lastID, oldChallenge.id, roundId, 'a'.repeat(64), nowMs(), nowMs(), nowMs() + 30000]
        );
        await run(
            database,
            `INSERT INTO campfire_challenge_score_events
                (challenge_id, round_id, campfire_id, controller_assignment_id,
                 actor_user_id, actor_youth_id, event_key, event_type, delta,
                 resulting_score, created_at_ms, created_at)
             VALUES (?, ?, 1, ?, 2, 2, 'before-abort', 'controller', 5, 5, ?, ?)`,
            [oldChallenge.id, roundId, assignment.lastID, nowMs(), now()]
        );
        await run(
            database,
            `INSERT INTO campfire_challenge_rounds
                (challenge_id, round_number, game_key, status, completed_at_ms,
                 created_by_user_id, created_at, updated_at)
             VALUES (?, 2, 'completed-history', 'completed', ?, 1, ?, ?)`,
            [oldChallenge.id, nowMs(), now(), now()]
        );

        assert.equal((await lobbyService.getCurrentLobby(actor, true)).challenge.id, oldChallenge.id);
        timestampMs += 1000;
        const aborted = await challengeService.abortChallenge(oldChallenge.id, actor);
        assert.equal(aborted.challenge.status, 'cancelled');
        assert.equal(aborted.already_cancelled, false);
        assert.deepEqual(aborted.cleanup, {
            rounds_cancelled: 1,
            controller_assignments_released: 1,
            device_leases_released: 1,
            participants_ended: 1
        });
        assert.equal(await lobbyService.getCurrentLobby(actor, true), null);
        assert.equal((await get(database, 'SELECT status FROM campfire_challenge_rounds WHERE id = ?', [roundId])).status,
            'cancelled');
        assert.equal((await get(
            database,
            "SELECT status FROM campfire_challenge_rounds WHERE challenge_id = ? AND game_key = 'completed-history'",
            [oldChallenge.id]
        )).status, 'completed');
        assert.notEqual((await get(
            database,
            'SELECT released_at FROM campfire_challenge_controller_assignments WHERE id = ?',
            [assignment.lastID]
        )).released_at, null);
        const releasedLease = await get(
            database,
            'SELECT released_at_ms, release_reason FROM campfire_challenge_controller_leases WHERE assignment_id = ?',
            [assignment.lastID]
        );
        assert.equal(releasedLease.released_at_ms, nowMs());
        assert.equal(releasedLease.release_reason, 'challenge_aborted');
        await assert.rejects(
            engineService.applyControllerScore(roundId, {
                assignment_id: assignment.lastID,
                event_key: 'after-abort',
                delta: 10
            }, { userId: 2, youthId: 2 }),
            error => error instanceof CampfireChallengeEngineError && error.code === 'ROUND_NOT_ACTIVE'
        );
        assert.equal((await get(
            database,
            "SELECT COUNT(*) count FROM campfire_challenge_score_events WHERE event_key = 'after-abort'"
        )).count, 0);
        assert.deepEqual(await all(
            database,
            `SELECT group_id, youth_id, joined_at, status, role
             FROM small_group_members ORDER BY id`
        ), membershipsBefore);
        assert.deepEqual({
            life: await get(database, 'SELECT COUNT(*) count, SUM(amount) total FROM point_transactions'),
            game: await get(database, 'SELECT COUNT(*) count, SUM(score) total FROM game_score_logs')
        }, ledgersBefore);
        assert.equal((await challengeService.listChallenges()).some(item => item.id === oldChallenge.id), false);

        const repeated = await challengeService.abortChallenge(oldChallenge.id, actor);
        assert.equal(repeated.already_cancelled, true);
        assert.deepEqual(repeated.cleanup, {
            rounds_cancelled: 0,
            controller_assignments_released: 0,
            device_leases_released: 0,
            participants_ended: 0
        });

        const newChallenge = await challengeService.createChallenge({
            title: 'Two Campfire Recovery Event',
            campfire_ids: [1, 2]
        }, actor);
        const newLobby = await lobbyService.openLobby(newChallenge.id, actor);
        assert.equal(newLobby.challenge.id, newChallenge.id);
        assert.equal(newLobby.challenge.status, 'lobby_open');
        assert.equal(newLobby.teams.length, 2);
        assert.equal((await lobbyService.getCurrentLobby(actor, true)).challenge.id, newChallenge.id);

        await run(database, "UPDATE campfire_challenges SET status = 'completed' WHERE id = ?", [newChallenge.id]);
        await assert.rejects(
            challengeService.abortChallenge(newChallenge.id, actor),
            error => error instanceof CampfireChallengeError && error.code === 'CHALLENGE_ALREADY_COMPLETED'
        );
    });
