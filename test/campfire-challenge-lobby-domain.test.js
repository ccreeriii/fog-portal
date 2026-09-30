'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const sqlite3 = require('sqlite3').verbose();

const {
    CampfireChallengeLobbyError,
    ensureCampfireChallengeLobbySchema,
    createCampfireChallengeLobbyService
} = require('../lib/campfire-challenge-lobby');

const {
    ensureCampfireChallengeEngineSchema,
    createCampfireChallengeEngineService
} = require('../lib/campfire-challenge-engine');

const {
    ensureCampfireChallengeDeviceLeaseSchema,
    createCampfireChallengeDeviceLeaseService
} = require('../lib/campfire-challenge-device-lease');

function run(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.run(
            sql,
            params,
            function callback(error) {
                if (error) return reject(error);

                resolve({
                    lastID: this.lastID,
                    changes: this.changes
                });
            }
        );
    });
}

function close(database) {
    return new Promise((resolve, reject) => {
        database.close(error =>
            error
                ? reject(error)
                : resolve()
        );
    });
}

async function createFixture() {
    const database =
        new sqlite3.Database(':memory:');

    await run(
        database,
        `CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            username TEXT,
            youth_id INTEGER
        )`
    );

    await run(
        database,
        `CREATE TABLE youth (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            profile_picture TEXT
        )`
    );

    await run(
        database,
        `CREATE TABLE small_groups (
            id INTEGER PRIMARY KEY,
            name TEXT,
            leader_id INTEGER,
            logo TEXT,
            group_type TEXT,
            games_enabled INTEGER
        )`
    );

    await run(
        database,
        `CREATE TABLE small_group_members (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER,
            youth_id INTEGER,
            status TEXT,
            role TEXT,
            UNIQUE(group_id, youth_id)
        )`
    );

    await run(
        database,
        `CREATE TABLE campfire_challenges (
            id INTEGER PRIMARY KEY,
            title TEXT NOT NULL,
            status TEXT NOT NULL,
            created_by_user_id INTEGER NOT NULL,
            created_by_youth_id INTEGER,
            host_user_id INTEGER NOT NULL,
            host_youth_id INTEGER,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )`
    );

    await run(
        database,
        `CREATE TABLE campfire_challenge_teams (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            challenge_id INTEGER NOT NULL,
            campfire_id INTEGER NOT NULL,
            created_at TEXT NOT NULL,
            UNIQUE(challenge_id, campfire_id)
        )`
    );

    await ensureCampfireChallengeLobbySchema(
        database
    );

    for (const [id, name] of [
        [1, 'Alice'],
        [2, 'Bob'],
        [3, 'Outsider'],
        [4, 'Leader']
    ]) {
        await run(
            database,
            `INSERT INTO youth
                (id, name)
             VALUES (?, ?)`,
            [id, name]
        );

        await run(
            database,
            `INSERT INTO users
                (id, username, youth_id)
             VALUES (?, ?, ?)`,
            [
                id,
                `${name.toLowerCase()}@test.local`,
                id
            ]
        );
    }

    for (const group of [
        [10, 'TorchBearers', 4],
        [11, 'Dad Buds', 4],
        [12, 'Other Campfire', 4]
    ]) {
        await run(
            database,
            `INSERT INTO small_groups (
                id,
                name,
                leader_id,
                group_type,
                games_enabled
             ) VALUES (?, ?, ?, 'campfire', 1)`,
            group
        );
    }

    for (const membership of [
        [10, 1, 'Approved'],
        [11, 1, 'Approved'],
        [10, 2, 'Approved'],
        [12, 3, 'Approved']
    ]) {
        await run(
            database,
            `INSERT INTO small_group_members (
                group_id,
                youth_id,
                status,
                role
             ) VALUES (?, ?, ?, 'Member')`,
            membership
        );
    }

    for (const challenge of [
        [100, 'Challenge One'],
        [101, 'Challenge Two']
    ]) {
        await run(
            database,
            `INSERT INTO campfire_challenges (
                id,
                title,
                status,
                created_by_user_id,
                created_by_youth_id,
                host_user_id,
                host_youth_id,
                created_at,
                updated_at
             ) VALUES (
                ?, ?, 'setup',
                4, 4, 4, 4,
                '2026-09-25T00:00:00.000Z',
                '2026-09-25T00:00:00.000Z'
             )`,
            challenge
        );

        for (const campfireId of [
            10,
            11
        ]) {
            await run(
                database,
                `INSERT INTO
                    campfire_challenge_teams (
                        challenge_id,
                        campfire_id,
                        created_at
                    )
                 VALUES (?, ?, ?)`,
                [
                    challenge[0],
                    campfireId,
                    '2026-09-25T00:00:00.000Z'
                ]
            );
        }
    }

    let clockMs =
        Date.parse(
            '2026-09-25T01:00:00.000Z'
        );

    const service =
        createCampfireChallengeLobbyService({
            database,
            now: () =>
                new Date(
                    clockMs
                ).toISOString(),
            nowMs: () =>
                clockMs
        });

    return {
        database,
        service,
        advance(ms) {
            clockMs += ms;
        }
    };
}

function actor(id) {
    return {
        userId: id,
        youthId: id
    };
}

test(
    'lobby lifecycle uses existing Campfire membership without copying membership',
    async () => {
        const fixture =
            await createFixture();

        const {
            database,
            service
        } = fixture;

        try {
            const opened =
                await service.openLobby(
                    100,
                    actor(4)
                );

            assert.equal(
                opened.challenge.status,
                'lobby_open'
            );

            const current =
                await service.getCurrentLobby(
                    actor(1),
                    false
                );

            assert.equal(
                current.challenge.id,
                100
            );

            assert.deepEqual(
                current.eligible_campfires.map(
                    campfire =>
                        campfire.id
                ),
                [11, 10].sort(
                    (a, b) => {
                        const names = {
                            10: 'TorchBearers',
                            11: 'Dad Buds'
                        };

                        return names[a]
                            .localeCompare(
                                names[b]
                            );
                    }
                )
            );

            const before =
                await new Promise(
                    (resolve, reject) => {
                        database.get(
                            `SELECT COUNT(*) AS total
                             FROM small_group_members`,
                            (error, row) =>
                                error
                                    ? reject(error)
                                    : resolve(
                                        row.total
                                    )
                        );
                    }
                );

            let lobby =
                await service.joinLobby(
                    100,
                    actor(1),
                    10
                );

            assert.equal(
                lobby.me.campfire_id,
                10
            );

            assert.equal(
                lobby.me.ready,
                false
            );

            lobby =
                await service.setReady(
                    100,
                    actor(1),
                    true
                );

            assert.equal(
                lobby.me.ready,
                true
            );

            lobby =
                await service.joinLobby(
                    100,
                    actor(1),
                    11
                );

            assert.equal(
                lobby.me.campfire_id,
                11
            );

            await service.leaveLobby(
                100,
                actor(1)
            );

            lobby =
                await service.joinLobby(
                    100,
                    actor(1),
                    11
                );

            assert.equal(
                lobby.me.campfire_id,
                11
            );

            const after =
                await new Promise(
                    (resolve, reject) => {
                        database.get(
                            `SELECT COUNT(*) AS total
                             FROM small_group_members`,
                            (error, row) =>
                                error
                                    ? reject(error)
                                    : resolve(
                                        row.total
                                    )
                        );
                    }
                );

            assert.equal(
                after,
                before
            );

            await assert.rejects(
                () =>
                    service.openLobby(
                        101,
                        actor(4)
                    ),
                error =>
                    error instanceof
                        CampfireChallengeLobbyError &&
                    error.code ===
                        'ANOTHER_LOBBY_ALREADY_OPEN'
            );

            const outsider =
                await service.getCurrentLobby(
                    actor(3),
                    false
                );

            assert.equal(
                outsider,
                null
            );

            await assert.rejects(
                () =>
                    service.joinLobby(
                        100,
                        actor(3),
                        12
                    ),
                error =>
                    error instanceof
                        CampfireChallengeLobbyError &&
                    error.code ===
                        'CAMPFIRE_JOIN_FORBIDDEN'
            );

            await service.closeLobby(
                100,
                actor(4)
            );

            const none =
                await service.getCurrentLobby(
                    actor(1),
                    false
                );

            assert.equal(
                none,
                null
            );
        } finally {
            await close(database);
        }
    }
);

test(
    'heartbeat creates temporary online presence and ready state remains independent',
    async () => {
        const fixture =
            await createFixture();

        const {
            database,
            service,
            advance
        } = fixture;

        try {
            await service.openLobby(
                100,
                actor(4)
            );

            let lobby =
                await service.joinLobby(
                    100,
                    actor(2),
                    10
                );

            assert.equal(
                lobby.participants[0].online,
                true
            );

            advance(
                61 * 1000
            );

            lobby =
                await service.getLobbySnapshot(
                    100,
                    actor(2),
                    false
                );

            assert.equal(
                lobby.participants[0].online,
                false
            );

            await service.heartbeat(
                100,
                actor(2)
            );

            lobby =
                await service.getLobbySnapshot(
                    100,
                    actor(2),
                    false
                );

            assert.equal(
                lobby.participants[0].online,
                true
            );

            assert.equal(
                lobby.participants[0].ready,
                false
            );
        } finally {
            await close(database);
        }
    }
);

test(
    'Campfire switching transactionally releases controller authority and permits a clean reclaim',
    async () => {
        const fixture =
            await createFixture();

        const {
            database,
            service: lobby
        } = fixture;

        const timestamp =
            '2026-09-25T01:00:00.000Z';

        const timestampMs =
            Date.parse(timestamp);

        try {
            await ensureCampfireChallengeEngineSchema(
                database
            );

            await ensureCampfireChallengeDeviceLeaseSchema(
                database
            );

            const engine =
                createCampfireChallengeEngineService({
                    database,
                    now: () => timestamp,
                    nowMs: () => timestampMs
                });

            const leases =
                createCampfireChallengeDeviceLeaseService({
                    database,
                    nowMs: () => timestampMs
                });

            await lobby.openLobby(
                100,
                actor(4)
            );

            await lobby.joinLobby(
                100,
                actor(1),
                10
            );

            const prepared =
                await engine.createRound(
                    100,
                    {
                        game_key: 'mission.carry-the-flame',
                        duration_ms: 180000
                    },
                    actor(4)
                );

            const first =
                await engine.claimController(
                    prepared.round.id,
                    actor(1)
                );

            const firstLease =
                await leases.acquireLease(
                    first.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001'
                    }
                );

            await lobby.joinLobby(
                100,
                actor(1),
                11
            );

            const releasedFirst =
                await new Promise((resolve, reject) => {
                    database.get(
                        `SELECT a.released_at,
                                l.released_at_ms,
                                l.release_reason
                         FROM campfire_challenge_controller_assignments a
                         JOIN campfire_challenge_controller_leases l
                           ON l.assignment_id = a.id
                         WHERE a.id = ?`,
                        [first.assignment_id],
                        (error, row) => error ? reject(error) : resolve(row)
                    );
                });

            assert.ok(releasedFirst.released_at);
            assert.equal(releasedFirst.released_at_ms, timestampMs);
            assert.equal(releasedFirst.release_reason, 'campfire_changed');

            const second =
                await engine.claimController(
                    prepared.round.id,
                    actor(1)
                );

            assert.equal(second.campfire_id, 11);
            assert.notEqual(second.assignment_id, first.assignment_id);

            const secondLease =
                await leases.acquireLease(
                    second.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001'
                    }
                );

            await assert.rejects(
                () => leases.releaseOwnLease(
                    second.assignment_id,
                    actor(2),
                    {
                        device_id: 'controller-device-switch-A001',
                        lease_token: secondLease.lease_token
                    }
                ),
                error => error.code === 'CONTROLLER_IDENTITY_MISMATCH'
            );

            await lobby.joinLobby(
                100,
                actor(1),
                10
            );

            const third =
                await engine.claimController(
                    prepared.round.id,
                    actor(1)
                );

            assert.equal(third.campfire_id, 10);

            const thirdLease =
                await leases.acquireLease(
                    third.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001'
                    }
                );

            const active =
                await new Promise((resolve, reject) => {
                    database.get(
                        `SELECT COUNT(*) AS count,
                                COUNT(DISTINCT youth_id) AS youths,
                                COUNT(DISTINCT participant_id) AS participants
                         FROM campfire_challenge_controller_assignments
                         WHERE round_id = ?
                           AND released_at IS NULL`,
                        [prepared.round.id],
                        (error, row) => error ? reject(error) : resolve(row)
                    );
                });

            assert.deepEqual(active, {
                count: 1,
                youths: 1,
                participants: 1
            });

            /* Simulate a forensic stale row to verify defense in depth. */
            await run(
                database,
                `UPDATE campfire_challenge_participants
                 SET campfire_id = 11
                 WHERE youth_id = 1
                   AND challenge_id = 100`
            );

            await assert.rejects(
                () => leases.assertLease(
                    third.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001',
                        lease_token: thirdLease.lease_token
                    }
                ),
                error => error.code === 'CONTROLLER_ASSIGNMENT_NOT_ACTIVE'
            );

            await assert.rejects(
                () => leases.assertRoundLeasesReady(
                    prepared.round.id
                ),
                error => error.code === 'CONTROLLER_ASSIGNMENT_MISMATCH'
            );

            const snapshot =
                await engine.getSnapshot(100);

            assert.equal(snapshot.controllers.length, 0);
            assert.equal(snapshot.teams.find(team => team.campfire_id === 10).controller_count, 0);

            const staleRelease =
                await leases.releaseOwnLease(
                    third.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001',
                        lease_token: thirdLease.lease_token
                    }
                );

            assert.equal(staleRelease.released, true);
            assert.equal(staleRelease.assignment_released, true);

            await assert.rejects(
                () => leases.releaseOwnLease(
                    third.assignment_id,
                    actor(1),
                    {
                        device_id: 'controller-device-switch-A001',
                        lease_token: thirdLease.lease_token
                    }
                ),
                error => error.code === 'CONTROLLER_ASSIGNMENT_NOT_ACTIVE'
            );

            assert.ok(firstLease.lease_token);
        } finally {
            await close(database);
        }
    }
);

test(
    'lobby chat supports author edit/delete and manager moderation without logging duplicate membership',
    async () => {
        const fixture =
            await createFixture();

        const {
            database,
            service
        } = fixture;

        try {
            await service.openLobby(
                100,
                actor(4)
            );

            await service.joinLobby(
                100,
                actor(1),
                10
            );

            await service.joinLobby(
                100,
                actor(2),
                10
            );

            const sent =
                await service.sendMessage(
                    100,
                    actor(1),
                    'Hello lobby',
                    false
                );

            await service.editMessage(
                100,
                sent.id,
                actor(1),
                'Hello Campfires'
            );

            await assert.rejects(
                () =>
                    service.editMessage(
                        100,
                        sent.id,
                        actor(2),
                        'Not mine'
                    ),
                error =>
                    error instanceof
                        CampfireChallengeLobbyError &&
                    error.code ===
                        'MESSAGE_EDIT_FORBIDDEN'
            );

            await service.deleteMessage(
                100,
                sent.id,
                actor(4),
                true
            );

            const lobby =
                await service.getLobbySnapshot(
                    100,
                    actor(4),
                    true
                );

            assert.equal(
                lobby.messages.length,
                1
            );

            assert.equal(
                lobby.messages[0].is_deleted,
                true
            );

            assert.equal(
                lobby.messages[0].message,
                ''
            );

            assert.equal(
                lobby.messages[0].deletion_kind,
                'moderator'
            );

            const leaderMessage =
                await service.sendMessage(
                    100,
                    actor(4),
                    'Host announcement',
                    true
                );

            assert.ok(
                leaderMessage.id > 0
            );
        } finally {
            await close(database);
        }
    }
);
