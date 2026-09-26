'use strict';

const assert =
    require('node:assert/strict');

const http =
    require('node:http');

const {
    test
} =
    require('node:test');

const sqlite3 =
    require('sqlite3');

const {
    io:
        createClient
} =
    require('socket.io-client');

const {
    createCampfireChallengeRealtime
} =
    require('../lib/campfire-challenge-realtime');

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
                error =>
                    error
                        ? reject(error)
                        : resolve()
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
                (error, row) =>
                    error
                        ? reject(error)
                        : resolve(row || null)
            );
        }
    );
}

function closeDatabase(
    db
) {
    return new Promise(
        resolve =>
            db.close(
                () => resolve()
            )
    );
}

function listen(
    server
) {
    return new Promise(
        (resolve, reject) => {
            server.once(
                'error',
                reject
            );

            server.listen(
                0,
                '127.0.0.1',
                () => {
                    server.off(
                        'error',
                        reject
                    );

                    resolve();
                }
            );
        }
    );
}

function closeServer(
    server
) {
    return new Promise(
        resolve => {
            if (!server.listening) {
                resolve();
                return;
            }

            server.close(
                () => resolve()
            );
        }
    );
}

function waitForEvent(
    socket,
    eventName,
    timeoutMs = 2000
) {
    return new Promise(
        (resolve, reject) => {
            const timer =
                setTimeout(
                    () => {
                        reject(
                            new Error(
                                `Timed out waiting for ${eventName}`
                            )
                        );
                    },
                    timeoutMs
                );

            socket.once(
                eventName,
                value => {
                    clearTimeout(
                        timer
                    );

                    resolve(
                        value
                    );
                }
            );
        }
    );
}

function emitWithAck(
    socket,
    eventName,
    payload
) {
    return new Promise(
        resolve => {
            socket.emit(
                eventName,
                payload,
                response =>
                    resolve(
                        response
                    )
            );
        }
    );
}

function createPermissiveDeviceLeaseService() {
    return {
        async acquireLease(
            assignmentId
        ) {
            return {
                lease: {
                    assignment_id:
                        Number(
                            assignmentId
                        ),

                    generation:
                        1,

                    expires_at_ms:
                        Date.now() +
                        30000
                },

                lease_token:
                    'permissive_lease_token_1234567890',

                resumed:
                    false
            };
        },

        async refreshLease(
            assignmentId
        ) {
            return {
                assignment_id:
                    Number(
                        assignmentId
                    ),

                generation:
                    1,

                expires_at_ms:
                    Date.now() +
                    30000,

                active:
                    true
            };
        },

        async releaseOwnLease() {
            return {
                released:
                    true
            };
        },

        async forceReleaseLease() {
            return {
                released:
                    true
            };
        },

        async assertRoundLeasesReady() {
            return true;
        }
    };
}


function createMissionServiceStub() {
    async function unexpectedMissionMutation() {
        throw new Error(
            'Mission-specific mutation is not expected in generic Challenge realtime tests.'
        );
    }

    return {
        async getPublicState() {
            return null;
        },

        submitChoice:
            unexpectedMissionMutation,

        revealCurrentQuestion:
            unexpectedMissionMutation,

        advanceQuestion:
            unexpectedMissionMutation
    };
}

async function setup() {
    const db =
        new sqlite3.Database(
            ':memory:'
        );

    await exec(
        db,
        `
        CREATE TABLE campfire_challenges (
            id INTEGER PRIMARY KEY,
            title TEXT,
            status TEXT
        );

        CREATE TABLE campfire_challenge_teams (
            id INTEGER PRIMARY KEY,
            challenge_id INTEGER,
            campfire_id INTEGER
        );

        CREATE TABLE small_group_members (
            id INTEGER PRIMARY KEY,
            group_id INTEGER,
            youth_id INTEGER,
            status TEXT
        );
        `
    );

    await run(
        db,
        `INSERT INTO
            campfire_challenges (
                id,
                title,
                status
            )
         VALUES (
            1,
            'Realtime Test',
            'lobby_open'
         )`
    );

    await run(
        db,
        `INSERT INTO
            campfire_challenge_teams (
                id,
                challenge_id,
                campfire_id
            )
         VALUES (
            1,
            1,
            10
         )`
    );

    await run(
        db,
        `INSERT INTO
            small_group_members (
                id,
                group_id,
                youth_id,
                status
            )
         VALUES (
            1,
            10,
            2,
            'Approved'
         )`
    );

    let snapshotVersion = 0;

    const engineService = {
        async getSnapshot(
            challengeId
        ) {
            snapshotVersion +=
                1;

            const challenge =
                await get(
                    db,
                    `SELECT id, title, status
                     FROM campfire_challenges
                     WHERE id = ?`,
                    [Number(challengeId)]
                );

            return {
                challenge,

                round:
                    null,

                teams: [],

                controllers: [],

                generated_at_ms:
                    snapshotVersion
            };
        }
    };

    const server =
        http.createServer(
            (
                request,
                response
            ) => {
                response.statusCode =
                    200;

                response.end(
                    'ok'
                );
            }
        );

    const realtime =
        createCampfireChallengeRealtime({
            httpServer:
                server,

            database:
                db,

            engineService,

            deviceLeaseService:
                createPermissiveDeviceLeaseService(),

            missionService:
                createMissionServiceStub(),

            authenticate:
                async request => {
                    const raw =
                        request.headers[
                            'x-test-user'
                        ];

                    const youthId =
                        Number(
                            raw
                        );

                    if (
                        !Number.isSafeInteger(
                            youthId
                        ) ||
                        youthId <= 0
                    ) {
                        return null;
                    }

                    return {
                        userId:
                            youthId,

                        youthId,

                        username:
                            `user${youthId}`,

                        permissions:
                            youthId === 9
                                ? [
                                    'access_discipleship',
                                    'edit_entries'
                                ]
                                : []
                    };
                },

            canManage:
                auth =>
                    auth.permissions.includes(
                        'access_discipleship'
                    ) &&
                    auth.permissions.includes(
                        'edit_entries'
                    )
        });

    await listen(
        server
    );

    const address =
        server.address();

    const url =
        `http://127.0.0.1:${address.port}`;

    function client(
        youthId,
        options = {}
    ) {
        return createClient(
            url,
            {
                autoConnect:
                    false,

                reconnection:
                    false,

                forceNew:
                    true,

                transports: [
                    'websocket'
                ],

                extraHeaders:
                    youthId
                        ? {
                            'x-test-user':
                                String(
                                    youthId
                                )
                        }
                        : {},

                ...options
            }
        );
    }

    return {
        db,
        server,
        realtime,
        client
    };
}

test(
    'Socket.IO handshake rejects unauthenticated connections',
    async t => {
        const context =
            await setup();

        t.after(
            async () => {
                await context
                    .realtime
                    .close();

                await closeServer(
                    context.server
                );

                await closeDatabase(
                    context.db
                );
            }
        );

        const socket =
            context.client(
                null
            );

        t.after(
            () => socket.close()
        );

        const errorPromise =
            waitForEvent(
                socket,
                'connect_error'
            );

        socket.connect();

        const error =
            await errorPromise;

        assert.equal(
            error.data.code,
            'AUTHENTICATION_REQUIRED'
        );
    }
);

test(
    'eligible Campfire member auto-subscribes from handshake and immediately receives authoritative snapshot',
    async t => {
        const context =
            await setup();

        t.after(
            async () => {
                await context
                    .realtime
                    .close();

                await closeServer(
                    context.server
                );

                await closeDatabase(
                    context.db
                );
            }
        );

        const socket =
            context.client(
                2,
                {
                    auth: {
                        challenge_id:
                            1
                    }
                }
            );

        t.after(
            () => socket.close()
        );

        const snapshotPromise =
            waitForEvent(
                socket,
                'challenge:snapshot'
            );

        socket.connect();

        const envelope =
            await snapshotPromise;

        assert.equal(
            envelope.challenge_id,
            1
        );

        assert.equal(
            envelope.can_manage,
            false
        );

        assert.equal(
            envelope.snapshot
                .challenge
                .id,
            1
        );
    }
);

test(
    'nonmember cannot subscribe while authorized manager can',
    async t => {
        const context =
            await setup();

        t.after(
            async () => {
                await context
                    .realtime
                    .close();

                await closeServer(
                    context.server
                );

                await closeDatabase(
                    context.db
                );
            }
        );

        const nonmember =
            context.client(
                3
            );

        const manager =
            context.client(
                9
            );

        t.after(
            () => {
                nonmember.close();
                manager.close();
            }
        );

        nonmember.connect();

        await waitForEvent(
            nonmember,
            'connect'
        );

        const denied =
            await emitWithAck(
                nonmember,
                'challenge:subscribe',
                {
                    challenge_id:
                        1
                }
            );

        assert.equal(
            denied.success,
            false
        );

        assert.equal(
            denied.code,
            'NOT_ELIGIBLE_FOR_CHALLENGE'
        );

        manager.connect();

        await waitForEvent(
            manager,
            'connect'
        );

        const snapshotPromise =
            waitForEvent(
                manager,
                'challenge:snapshot'
            );

        const allowedPromise =
            emitWithAck(
                manager,
                'challenge:subscribe',
                {
                    challenge_id:
                        1
                }
            );

        const [
            allowed,
            snapshot
        ] =
            await Promise.all([
                allowedPromise,
                snapshotPromise
            ]);

        assert.equal(
            allowed.success,
            true
        );

        assert.equal(
            allowed.can_manage,
            true
        );

        assert.equal(
            snapshot.snapshot
                .challenge
                .id,
            1
        );
    }
);

test(
    'Challenge room broadcast and reconnect both recover authoritative snapshot state',
    async t => {
        const context =
            await setup();

        t.after(
            async () => {
                await context
                    .realtime
                    .close();

                await closeServer(
                    context.server
                );

                await closeDatabase(
                    context.db
                );
            }
        );

        const first =
            context.client(
                2,
                {
                    auth: {
                        challenge_id:
                            1
                    }
                }
            );

        t.after(
            () => first.close()
        );

        const firstSnapshot =
            waitForEvent(
                first,
                'challenge:snapshot'
            );

        first.connect();

        await firstSnapshot;

        const broadcastPromise =
            waitForEvent(
                first,
                'challenge:snapshot'
            );

        await context
            .realtime
            .broadcastSnapshot(
                1
            );

        const broadcast =
            await broadcastPromise;

        assert.equal(
            broadcast.challenge_id,
            1
        );

        first.close();

        const reconnect =
            context.client(
                2,
                {
                    auth: {
                        challenge_id:
                            1
                    }
                }
            );

        t.after(
            () => reconnect.close()
        );

        const recoveredPromise =
            waitForEvent(
                reconnect,
                'challenge:snapshot'
            );

        reconnect.connect();

        const recovered =
            await recoveredPromise;

        assert.equal(
            recovered.challenge_id,
            1
        );

        assert.equal(
            recovered.snapshot
                .challenge
                .id,
            1
        );
    }
);

test(
    'abort broadcast sends cancelled authority, evicts the stale room, and blocks reconnect',
    async t => {
        const context =
            await setup();

        t.after(
            async () => {
                await context
                    .realtime
                    .close();

                await closeServer(
                    context.server
                );

                await closeDatabase(
                    context.db
                );
            }
        );

        const manager =
            context.client(
                9,
                {
                    auth: {
                        challenge_id:
                            1
                    }
                }
            );

        t.after(
            () => manager.close()
        );

        const initial =
            waitForEvent(
                manager,
                'challenge:snapshot'
            );

        manager.connect();
        await initial;

        await run(
            context.db,
            `UPDATE campfire_challenges
             SET status = 'cancelled'
             WHERE id = 1`
        );

        const snapshotPromise =
            waitForEvent(
                manager,
                'challenge:snapshot'
            );

        const abortedPromise =
            waitForEvent(
                manager,
                'challenge:aborted'
            );

        await context
            .realtime
            .broadcastChallengeAborted(
                1
            );

        const [snapshot, aborted] =
            await Promise.all([
                snapshotPromise,
                abortedPromise
            ]);

        assert.equal(
            snapshot.snapshot.challenge.status,
            'cancelled'
        );

        assert.deepEqual(
            aborted,
            {
                challenge_id: 1,
                status: 'cancelled'
            }
        );

        const staleRefresh =
            await new Promise(
                resolve => manager.emit(
                    'challenge:refresh',
                    resolve
                )
            );

        assert.equal(
            staleRefresh.success,
            false
        );

        assert.equal(
            staleRefresh.code,
            'CHALLENGE_NOT_SUBSCRIBED'
        );

        const reconnect =
            context.client(
                9,
                {
                    auth: {
                        challenge_id:
                            1
                    }
                }
            );

        t.after(
            () => reconnect.close()
        );

        const rejected =
            waitForEvent(
                reconnect,
                'challenge:error'
            );

        reconnect.connect();

        assert.equal(
            (await rejected).code,
            'LOBBY_NOT_OPEN'
        );
    }
);
