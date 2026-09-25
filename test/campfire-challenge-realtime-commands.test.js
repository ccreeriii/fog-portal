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
            'Realtime Commands',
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

    const calls = [];

    let version = 0;

    const engineService = {
        async getSnapshot(
            challengeId
        ) {
            version += 1;

            return {
                challenge: {
                    id:
                        Number(
                            challengeId
                        )
                },

                round: {
                    id:
                        101,
                    challenge_id:
                        Number(
                            challengeId
                        ),
                    status:
                        'setup'
                },

                teams: [],

                controllers: [],

                generated_at_ms:
                    version
            };
        },

        async getRound(
            roundId
        ) {
            const id =
                Number(
                    roundId
                );

            return {
                id,
                challenge_id:
                    id === 999
                        ? 2
                        : 1,

                status:
                    'setup'
            };
        },

        async getControllerAssignment(
            assignmentId
        ) {
            const id =
                Number(
                    assignmentId
                );

            return {
                id,
                challenge_id:
                    id === 999
                        ? 2
                        : 1
            };
        },

        async createRound(
            challengeId,
            input,
            actor
        ) {
            calls.push({
                name:
                    'createRound',
                challengeId,
                input,
                actor
            });

            return {
                round: {
                    id:
                        101,
                    round_number:
                        1,
                    status:
                        'setup'
                }
            };
        },

        async claimController(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'claimController',
                roundId,
                actor
            });

            return {
                assignment_id:
                    201,
                slot_number:
                    1,
                campfire_id:
                    10,
                already_assigned:
                    false
            };
        },

        async releaseOwnController(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'releaseOwnController',
                roundId,
                actor
            });

            return {
                released:
                    true,
                assignment_id:
                    201
            };
        },

        async assignController(
            roundId,
            input,
            actor
        ) {
            calls.push({
                name:
                    'assignController',
                roundId,
                input,
                actor
            });

            return {
                assignment_id:
                    202
            };
        },

        async releaseController(
            assignmentId,
            actor
        ) {
            calls.push({
                name:
                    'releaseController',
                assignmentId,
                actor
            });

            return {};
        },

        async startRound(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'startRound',
                roundId,
                actor
            });

            return {
                round: {
                    status:
                        'active'
                }
            };
        },

        async pauseRound(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'pauseRound',
                roundId,
                actor
            });

            return {
                round: {
                    status:
                        'paused'
                }
            };
        },

        async resumeRound(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'resumeRound',
                roundId,
                actor
            });

            return {
                round: {
                    status:
                        'active'
                }
            };
        },

        async completeRound(
            roundId,
            actor
        ) {
            calls.push({
                name:
                    'completeRound',
                roundId,
                actor
            });

            return {
                round: {
                    status:
                        'completed'
                }
            };
        },

        async applyControllerScore(
            roundId,
            input,
            actor
        ) {
            calls.push({
                name:
                    'applyControllerScore',
                roundId,
                input,
                actor
            });

            return {
                duplicate:
                    false,
                event_id:
                    301,
                resulting_score:
                    25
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
        youthId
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

                extraHeaders: {
                    'x-test-user':
                        String(
                            youthId
                        )
                },

                auth: {
                    challenge_id:
                        1
                }
            }
        );
    }

    return {
        db,
        server,
        realtime,
        client,
        calls
    };
}

async function connectAndSubscribe(
    socket
) {
    const snapshotPromise =
        waitForEvent(
            socket,
            'challenge:snapshot'
        );

    socket.connect();

    await snapshotPromise;
}

test(
    'eligible member can self-claim and score while manager-only round creation is rejected',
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

        const member =
            context.client(
                2
            );

        t.after(
            () => member.close()
        );

        await connectAndSubscribe(
            member
        );

        const denied =
            await emitWithAck(
                member,
                'challenge:round:create',
                {
                    game_key:
                        'test.game'
                }
            );

        assert.equal(
            denied.success,
            false
        );

        assert.equal(
            denied.code,
            'MANAGER_PERMISSION_REQUIRED'
        );

        const claimBroadcast =
            waitForEvent(
                member,
                'challenge:snapshot'
            );

        const claim =
            await emitWithAck(
                member,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'command-device-0002'
                }
            );

        await claimBroadcast;

        assert.equal(
            claim.success,
            true
        );

        assert.equal(
            claim.assignment_id,
            201
        );

        const claimCall =
            context.calls.find(
                call =>
                    call.name ===
                    'claimController'
            );

        assert.equal(
            claimCall.actor.youthId,
            2
        );

        const scoreBroadcast =
            waitForEvent(
                member,
                'challenge:snapshot'
            );

        const score =
            await emitWithAck(
                member,
                'challenge:score',
                {
                    round_id:
                        101,

                    assignment_id:
                        201,

                    event_key:
                        'member2:event-1',

                    delta:
                        25,

                    device_id:
                        'command-device-0002',

                    lease_token:
                        'permissive_lease_token_1234567890'
                }
            );

        await scoreBroadcast;

        assert.equal(
            score.success,
            true
        );

        assert.equal(
            score.resulting_score,
            25
        );

        const scoreCall =
            context.calls.find(
                call =>
                    call.name ===
                    'applyControllerScore'
            );

        assert.equal(
            scoreCall.actor.youthId,
            2
        );

        assert.equal(
            scoreCall.input.event_key,
            'member2:event-1'
        );
    }
);

test(
    'manager can create rounds assign controllers and drive authoritative round lifecycle',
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
                9
            );

        t.after(
            () => manager.close()
        );

        await connectAndSubscribe(
            manager
        );

        const create =
            await emitWithAck(
                manager,
                'challenge:round:create',
                {
                    game_key:
                        'mission.one',

                    duration_ms:
                        120000
                }
            );

        assert.equal(
            create.success,
            true
        );

        assert.equal(
            create.round_id,
            101
        );

        const assign =
            await emitWithAck(
                manager,
                'challenge:controller:assign',
                {
                    round_id:
                        101,

                    campfire_id:
                        10,

                    youth_id:
                        2,

                    slot_number:
                        1
                }
            );

        assert.equal(
            assign.success,
            true
        );

        assert.equal(
            assign.assignment_id,
            202
        );

        const start =
            await emitWithAck(
                manager,
                'challenge:round:start',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            start.status,
            'active'
        );

        const pause =
            await emitWithAck(
                manager,
                'challenge:round:pause',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            pause.status,
            'paused'
        );

        const resume =
            await emitWithAck(
                manager,
                'challenge:round:resume',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            resume.status,
            'active'
        );

        const complete =
            await emitWithAck(
                manager,
                'challenge:round:complete',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            complete.status,
            'completed'
        );

        const release =
            await emitWithAck(
                manager,
                'challenge:controller:release',
                {
                    assignment_id:
                        202
                }
            );

        assert.equal(
            release.success,
            true
        );

        assert.equal(
            release.released,
            true
        );

        for (
            const name
            of [
                'createRound',
                'assignController',
                'startRound',
                'pauseRound',
                'resumeRound',
                'completeRound',
                'releaseController'
            ]
        ) {
            assert.ok(
                context.calls.some(
                    call =>
                        call.name ===
                        name
                ),
                `Expected ${name} call`
            );
        }
    }
);

test(
    'socket commands cannot operate on a round or controller assignment from another Challenge',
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

        const member =
            context.client(
                2
            );

        const manager =
            context.client(
                9
            );

        t.after(
            () => {
                member.close();
                manager.close();
            }
        );

        await connectAndSubscribe(
            member
        );

        const score =
            await emitWithAck(
                member,
                'challenge:score',
                {
                    round_id:
                        999,

                    assignment_id:
                        201,

                    event_key:
                        'wrong-context',

                    delta:
                        10
                }
            );

        assert.equal(
            score.success,
            false
        );

        assert.equal(
            score.code,
            'CHALLENGE_CONTEXT_MISMATCH'
        );

        assert.equal(
            context.calls.some(
                call =>
                    call.name ===
                    'applyControllerScore'
            ),
            false
        );

        await connectAndSubscribe(
            manager
        );

        const release =
            await emitWithAck(
                manager,
                'challenge:controller:release',
                {
                    assignment_id:
                        999
                }
            );

        assert.equal(
            release.success,
            false
        );

        assert.equal(
            release.code,
            'CHALLENGE_CONTEXT_MISMATCH'
        );

        assert.equal(
            context.calls.some(
                call =>
                    call.name ===
                    'releaseController'
            ),
            false
        );
    }
);
