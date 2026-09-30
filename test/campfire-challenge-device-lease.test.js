'use strict';

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const {
    test
} =
    require('node:test');

const sqlite3 =
    require('sqlite3');

const {
    CONTROLLER_LEASE_TTL_MS,
    CampfireChallengeDeviceLeaseError,
    createCampfireChallengeDeviceLeaseService
} =
    require(
        '../lib/campfire-challenge-device-lease'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const PHASE1 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_v1.sql'
        ),
        'utf8'
    );

const PHASE2 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_phase2_lobby.sql'
        ),
        'utf8'
    );

const PHASE3 =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_phase3_engine.sql'
        ),
        'utf8'
    );

const LEASE_MIGRATION =
    fs.readFileSync(
        path.join(
            ROOT,
            'migrations',
            '20260925_campfire_challenge_phase3_controller_leases.sql'
        ),
        'utf8'
    );

function exec(
    db,
    sql
) {
    return new Promise(
        (resolve, reject) => {
            db.exec(
                sql,
                error =>
                    error
                        ? reject(error)
                        : resolve()
            );
        }
    );
}

function run(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.run(
                sql,
                params,
                function callback(error) {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve({
                        lastID:
                            this.lastID,

                        changes:
                            this.changes
                    });
                }
            );
        }
    );
}

function get(
    db,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            db.get(
                sql,
                params,
                (error, row) => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve(
                        row || null
                    );
                }
            );
        }
    );
}

function close(
    db
) {
    return new Promise(
        resolve =>
            db.close(
                () => resolve()
            )
    );
}

async function setupDatabase({
    applyLeaseMigration =
        true
} = {}) {
    const db =
        new sqlite3.Database(
            ':memory:'
        );

    await exec(
        db,
        `
        PRAGMA foreign_keys = ON;

        CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            username TEXT,
            youth_id INTEGER
        );

        CREATE TABLE youth (
            id INTEGER PRIMARY KEY,
            name TEXT,
            profile_picture TEXT
        );

        CREATE TABLE small_groups (
            id INTEGER PRIMARY KEY,
            name TEXT,
            group_type TEXT,
            leader_id INTEGER
        );

        CREATE TABLE small_group_members (
            id INTEGER PRIMARY KEY,
            group_id INTEGER,
            youth_id INTEGER,
            joined_at TEXT,
            status TEXT,
            role TEXT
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
        `
    );

    await exec(
        db,
        PHASE1
    );

    await exec(
        db,
        PHASE2
    );

    await exec(
        db,
        PHASE3
    );

    if (applyLeaseMigration) {
        await exec(
            db,
            LEASE_MIGRATION
        );
    }

    for (
        let id = 1;
        id <= 3;
        id += 1
    ) {
        await run(
            db,
            `INSERT INTO youth (
                id,
                name
             )
             VALUES (?, ?)`,
            [
                id,
                `Member ${id}`
            ]
        );

        await run(
            db,
            `INSERT INTO users (
                id,
                username,
                youth_id
             )
             VALUES (?, ?, ?)`,
            [
                id,
                `member${id}@example.test`,
                id
            ]
        );
    }

    await run(
        db,
        `INSERT INTO small_groups (
            id,
            name,
            group_type,
            leader_id,
            games_enabled
         )
         VALUES (
            10,
            'Alpha Campfire',
            'campfire',
            1,
            1
         )`
    );

    await run(
        db,
        `INSERT INTO small_group_members (
            id,
            group_id,
            youth_id,
            joined_at,
            status,
            role
         )
         VALUES (
            1,
            10,
            1,
            '2026-09-25 11:00:00',
            'Approved',
            'Member'
         )`
    );

    await run(
        db,
        `INSERT INTO
            campfire_challenges (
                id,
                title,
                status,
                created_by_user_id,
                created_by_youth_id,
                host_user_id,
                host_youth_id,
                created_at,
                updated_at
            )
         VALUES (
            1,
            'Lease Test',
            'lobby_open',
            1,
            1,
            1,
            1,
            '2026-09-25 11:00:00',
            '2026-09-25 11:00:00'
         )`
    );

    await run(
        db,
        `INSERT INTO
            campfire_challenge_teams (
                challenge_id,
                campfire_id,
                created_at
            )
         VALUES (
            1,
            10,
            '2026-09-25 11:00:00'
         )`
    );

    const participant =
        await run(
            db,
            `INSERT INTO
                campfire_challenge_participants (
                    challenge_id,
                    youth_id,
                    user_id,
                    campfire_id,
                    joined_at,
                    last_seen_at_ms,
                    ready
                )
             VALUES (
                1,
                1,
                1,
                10,
                '2026-09-25 11:00:00',
                1000000,
                1
             )`
        );

    const round =
        await run(
            db,
            `INSERT INTO
                campfire_challenge_rounds (
                    challenge_id,
                    round_number,
                    game_key,
                    status,
                    duration_ms,
                    created_by_user_id,
                    created_at,
                    updated_at
                )
             VALUES (
                1,
                1,
                'lease.test',
                'setup',
                120000,
                1,
                '2026-09-25 11:00:00',
                '2026-09-25 11:00:00'
             )`
        );

    const assignment =
        await run(
            db,
            `INSERT INTO
                campfire_challenge_controller_assignments (
                    challenge_id,
                    round_id,
                    campfire_id,
                    participant_id,
                    youth_id,
                    user_id,
                    slot_number,
                    assigned_by_user_id,
                    assigned_at,
                    last_seen_at_ms
                )
             VALUES (
                1,
                ?,
                10,
                ?,
                1,
                1,
                1,
                1,
                '2026-09-25 11:00:00',
                1000000
             )`,
            [
                round.lastID,
                participant.lastID
            ]
        );

    await run(
        db,
        `INSERT INTO
            point_transactions (
                youth_id,
                amount
            )
         VALUES (
            1,
            777
         )`
    );

    await run(
        db,
        `INSERT INTO
            game_score_logs (
                youth_id,
                score
            )
         VALUES (
            1,
            888
         )`
    );

    return {
        db,
        participantId:
            participant.lastID,
        roundId:
            round.lastID,
        assignmentId:
            assignment.lastID
    };
}

function makeClock() {
    let value =
        1_000_000;

    return {
        nowMs:
            () => value,

        advance:
            milliseconds => {
                value +=
                    milliseconds;
            }
    };
}

function serviceFor(
    db,
    clock
) {
    return createCampfireChallengeDeviceLeaseService({
        database:
            db,

        nowMs:
            clock.nowMs
    });
}

const ACTOR = {
    userId:
        1,
    youthId:
        1
};

const DEVICE_A =
    'controller-device-A001';

const DEVICE_B =
    'controller-device-B002';

test(
    'device lease migration is isolated from Campfire membership, ordinary game scores, and Life Points',
    async t => {
        const context =
            await setupDatabase({
                applyLeaseMigration:
                    false
            });

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const membersBefore =
            await get(
                db,
                `SELECT COUNT(*) AS count
                 FROM small_group_members`
            );

        const pointsBefore =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM point_transactions`
            );

        const scoresBefore =
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(score) AS total
                 FROM game_score_logs`
            );

        await exec(
            db,
            LEASE_MIGRATION
        );

        const leaseTable =
            await get(
                db,
                `SELECT COUNT(*) AS count
                 FROM sqlite_master
                 WHERE
                    type = 'table'
                    AND
                    name =
                        'campfire_challenge_controller_leases'`
            );

        assert.equal(
            leaseTable.count,
            1
        );

        assert.deepEqual(
            await get(
                db,
                `SELECT COUNT(*) AS count
                 FROM small_group_members`
            ),
            membersBefore
        );

        assert.deepEqual(
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(amount) AS total
                 FROM point_transactions`
            ),
            pointsBefore
        );

        assert.deepEqual(
            await get(
                db,
                `SELECT
                    COUNT(*) AS count,
                    SUM(score) AS total
                 FROM game_score_logs`
            ),
            scoresBefore
        );
    }
);

test(
    'first device acquires a server-generated lease and raw token is never stored in SQLite',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const result =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        assert.equal(
            result.resumed,
            false
        );

        assert.equal(
            result.lease.active,
            true
        );

        assert.equal(
            result.lease.generation,
            1
        );

        assert.equal(
            typeof result.lease_token,
            'string'
        );

        assert.ok(
            result.lease_token.length >=
            32
        );

        const stored =
            await get(
                db,
                `SELECT
                    token_hash,
                    generation
                 FROM
                    campfire_challenge_controller_leases
                 WHERE
                    assignment_id = ?`,
                [
                    context.assignmentId
                ]
            );

        assert.equal(
            stored.generation,
            1
        );

        assert.equal(
            stored.token_hash.length,
            64
        );

        assert.notEqual(
            stored.token_hash,
            result.lease_token
        );
    }
);

test(
    'same device with valid secret resumes its lease while another device is blocked',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const first =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        clock.advance(
            5000
        );

        const resumed =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A,

                    lease_token:
                        first.lease_token
                }
            );

        assert.equal(
            resumed.resumed,
            true
        );

        assert.equal(
            resumed.lease.generation,
            1
        );

        assert.equal(
            resumed.lease_token,
            first.lease_token
        );

        await assert.rejects(
            () =>
                service.acquireLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_B
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_DEVICE_IN_USE'
        );

        await assert.rejects(
            () =>
                service.acquireLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_LEASE_TOKEN_REQUIRED'
        );
    }
);

test(
    'heartbeat refresh extends a valid lease and expired lease may be replaced by another device',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const first =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        const originalExpiry =
            first.lease.expires_at_ms;

        clock.advance(
            10000
        );

        const refreshed =
            await service.refreshLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A,

                    lease_token:
                        first.lease_token
                }
            );

        assert.ok(
            refreshed.expires_at_ms >
            originalExpiry
        );

        clock.advance(
            CONTROLLER_LEASE_TTL_MS +
            1
        );

        await assert.rejects(
            () =>
                service.refreshLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            first.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_LEASE_EXPIRED'
        );

        const replacement =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_B
                }
            );

        assert.equal(
            replacement.resumed,
            false
        );

        assert.equal(
            replacement.lease.generation,
            2
        );

        assert.notEqual(
            replacement.lease_token,
            first.lease_token
        );
    }
);

test(
    'lease ownership is identity-bound and active lobby participation remains required',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const lease =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        await assert.rejects(
            () =>
                service.assertLease(
                    context.assignmentId,
                    {
                        userId:
                            2,
                        youthId:
                            2
                    },
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            lease.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                (
                    error.code ===
                        'CONTROLLER_ASSIGNMENT_NOT_ACTIVE' ||
                    error.code ===
                        'CONTROLLER_IDENTITY_MISMATCH'
                )
        );

        await run(
            db,
            `UPDATE
                campfire_challenge_participants
             SET
                left_at =
                    '2026-09-25 12:00:00'
             WHERE
                id = ?`,
            [
                context.participantId
            ]
        );

        await assert.rejects(
            () =>
                service.assertLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            lease.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_ASSIGNMENT_NOT_ACTIVE'
        );
    }
);

test(
    'member release and manager force-release invalidate the active device lease',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const first =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        const released =
            await service.releaseOwnLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A,

                    lease_token:
                        first.lease_token
                }
            );

        assert.equal(
            released.released,
            true
        );

        await assert.rejects(
            () =>
                service.assertLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            first.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_ASSIGNMENT_NOT_ACTIVE'
        );

        const replacement =
            await run(
                db,
                `INSERT INTO campfire_challenge_controller_assignments (
                    challenge_id,
                    round_id,
                    campfire_id,
                    participant_id,
                    youth_id,
                    user_id,
                    slot_number,
                    assigned_by_user_id,
                    assigned_at,
                    last_seen_at_ms
                 )
                 SELECT challenge_id,
                        round_id,
                        campfire_id,
                        participant_id,
                        youth_id,
                        user_id,
                        slot_number,
                        assigned_by_user_id,
                        assigned_at,
                        last_seen_at_ms
                 FROM campfire_challenge_controller_assignments
                 WHERE id = ?`,
                [context.assignmentId]
            );

        const second =
            await service.acquireLease(
                replacement.lastID,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        assert.equal(
            second.lease.generation,
            1
        );

        const forced =
            await service.forceReleaseLease(
                replacement.lastID,
                {
                    userId:
                        3,
                    youthId:
                        3
                }
            );

        assert.equal(
            forced.released,
            true
        );

        await assert.rejects(
            () =>
                service.assertLease(
                    replacement.lastID,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            second.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_LEASE_NOT_ACTIVE'
        );
    }
);

test(
    'round readiness requires every active controller assignment to hold a live device lease',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        await assert.rejects(
            () =>
                service
                    .assertRoundLeasesReady(
                        context.roundId
                    ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_DEVICE_LEASES_NOT_READY'
        );

        await service.acquireLease(
            context.assignmentId,
            ACTOR,
            {
                device_id:
                    DEVICE_A
            }
        );

        assert.equal(
            await service
                .assertRoundLeasesReady(
                    context.roundId
                ),
            true
        );

        clock.advance(
            CONTROLLER_LEASE_TTL_MS +
            1
        );

        await assert.rejects(
            () =>
                service
                    .assertRoundLeasesReady(
                        context.roundId
                    ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_DEVICE_LEASES_NOT_READY'
        );
    }
);

test(
    'expired controller lease can be reacquired by its owner after the round has already started',
    async t => {
        const context =
            await setupDatabase();

        const db =
            context.db;

        t.after(
            () => close(db)
        );

        const clock =
            makeClock();

        const service =
            serviceFor(
                db,
                clock
            );

        const first =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A
                }
            );

        assert.equal(
            first.lease.generation,
            1
        );

        await run(
            db,
            `UPDATE
                campfire_challenge_rounds
             SET
                status = 'active',
                started_at_ms = ?
             WHERE
                id = ?`,
            [
                clock.nowMs(),
                context.roundId
            ]
        );

        clock.advance(
            CONTROLLER_LEASE_TTL_MS +
            1
        );

        await assert.rejects(
            () =>
                service.assertLease(
                    context.assignmentId,
                    ACTOR,
                    {
                        device_id:
                            DEVICE_A,

                        lease_token:
                            first.lease_token
                    }
                ),
            error =>
                error instanceof
                    CampfireChallengeDeviceLeaseError &&
                error.code ===
                    'CONTROLLER_LEASE_EXPIRED'
        );

        const recovered =
            await service.acquireLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A,

                    lease_token:
                        first.lease_token
                }
            );

        assert.equal(
            recovered.resumed,
            false
        );

        assert.equal(
            recovered.lease.active,
            true
        );

        assert.equal(
            recovered.lease.generation,
            2
        );

        assert.notEqual(
            recovered.lease_token,
            first.lease_token
        );

        const verified =
            await service.assertLease(
                context.assignmentId,
                ACTOR,
                {
                    device_id:
                        DEVICE_A,

                    lease_token:
                        recovered
                            .lease_token
                }
            );

        assert.equal(
            verified.active,
            true
        );
    }
);
