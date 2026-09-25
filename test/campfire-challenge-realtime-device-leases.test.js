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

function operationError(
    message,
    code,
    statusCode
) {
    const error =
        new Error(
            message
        );

    error.code =
        code;

    error.statusCode =
        statusCode;

    return error;
}

function createLeaseService() {
    const leases =
        new Map();

    let generation = 0;

    function requireLease(
        assignmentId,
        input
    ) {
        const lease =
            leases.get(
                Number(
                    assignmentId
                )
            );

        if (!lease) {
            throw operationError(
                'No active controller lease.',
                'CONTROLLER_LEASE_NOT_ACTIVE',
                409
            );
        }

        if (
            lease.deviceId !==
            input.device_id
        ) {
            throw operationError(
                'Controller belongs to another device.',
                'CONTROLLER_DEVICE_MISMATCH',
                403
            );
        }

        if (
            lease.token !==
            input.lease_token
        ) {
            throw operationError(
                'Invalid lease token.',
                'CONTROLLER_LEASE_TOKEN_INVALID',
                403
            );
        }

        return lease;
    }

    return {
        leases,

        async acquireLease(
            assignmentId,
            actor,
            input
        ) {
            const id =
                Number(
                    assignmentId
                );

            const current =
                leases.get(
                    id
                );

            if (current) {
                if (
                    current.deviceId !==
                    input.device_id
                ) {
                    throw operationError(
                        'Controller is active on another device.',
                        'CONTROLLER_DEVICE_IN_USE',
                        409
                    );
                }

                if (
                    current.token !==
                    input.lease_token
                ) {
                    throw operationError(
                        'Lease token required.',
                        'CONTROLLER_LEASE_TOKEN_REQUIRED',
                        409
                    );
                }

                return {
                    lease: {
                        assignment_id:
                            id,

                        generation:
                            current.generation,

                        expires_at_ms:
                            Date.now() +
                            30000
                    },

                    lease_token:
                        current.token,

                    resumed:
                        true
                };
            }

            generation += 1;

            const token =
                `device_lease_token_${id}_${generation}_abcdefghijklmnopqrstuvwxyz`;

            const lease = {
                deviceId:
                    input.device_id,

                token,

                generation
            };

            leases.set(
                id,
                lease
            );

            return {
                lease: {
                    assignment_id:
                        id,

                    generation,

                    expires_at_ms:
                        Date.now() +
                        30000
                },

                lease_token:
                    token,

                resumed:
                    false
            };
        },

        async refreshLease(
            assignmentId,
            actor,
            input
        ) {
            const lease =
                requireLease(
                    assignmentId,
                    input
                );

            return {
                assignment_id:
                    Number(
                        assignmentId
                    ),

                generation:
                    lease.generation,

                expires_at_ms:
                    Date.now() +
                    30000,

                active:
                    true
            };
        },

        async releaseOwnLease(
            assignmentId,
            actor,
            input
        ) {
            requireLease(
                assignmentId,
                input
            );

            leases.delete(
                Number(
                    assignmentId
                )
            );

            return {
                released:
                    true
            };
        },

        async forceReleaseLease(
            assignmentId
        ) {
            const existed =
                leases.delete(
                    Number(
                        assignmentId
                    )
                );

            return {
                released:
                    existed
            };
        },

        async assertRoundLeasesReady() {
            if (
                leases.size === 0
            ) {
                throw operationError(
                    'Controller device leases are not ready.',
                    'CONTROLLER_DEVICE_LEASES_NOT_READY',
                    409
                );
            }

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
            'Lease Wiring Test',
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

    const engineService = {
        async getSnapshot(
            challengeId
        ) {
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
                        1,
                    status:
                        'setup'
                },

                teams: [],
                controllers: [],
                generated_at_ms:
                    Date.now()
            };
        },

        async getRound(
            roundId
        ) {
            return {
                id:
                    Number(
                        roundId
                    ),

                challenge_id:
                    1,

                status:
                    'setup'
            };
        },

        async getControllerAssignment(
            assignmentId
        ) {
            return {
                id:
                    Number(
                        assignmentId
                    ),

                challenge_id:
                    1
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
                    true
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
        },

        async createRound() {
            throw new Error(
                'not used'
            );
        },

        async assignController() {
            throw new Error(
                'not used'
            );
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

        async pauseRound() {
            throw new Error(
                'not used'
            );
        },

        async resumeRound() {
            throw new Error(
                'not used'
            );
        },

        async completeRound() {
            throw new Error(
                'not used'
            );
        }
    };

    const leaseService =
        createLeaseService();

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
                leaseService,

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
                            `member${youthId}`,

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
        engineService,
        leaseService,
        calls,
        client
    };
}

async function connect(
    socket
) {
    const snapshot =
        waitForEvent(
            socket,
            'challenge:snapshot'
        );

    socket.connect();

    await snapshot;
}

test(
    'controller lease binds one device, supports refresh and reconnect, and gates score commands',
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
                2
            );

        const second =
            context.client(
                2
            );

        t.after(
            () => {
                first.close();
                second.close();
            }
        );

        await connect(
            first
        );

        const claim =
            await emitWithAck(
                first,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-A001'
                }
            );

        assert.equal(
            claim.success,
            true
        );

        assert.equal(
            claim.assignment_id,
            201
        );

        assert.equal(
            typeof claim.lease_token,
            'string'
        );

        assert.equal(
            claim.lease_resumed,
            false
        );

        const token =
            claim.lease_token;

        const refresh =
            await emitWithAck(
                first,
                'challenge:controller:lease-refresh',
                {
                    assignment_id:
                        201,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        token
                }
            );

        assert.equal(
            refresh.success,
            true
        );

        const score =
            await emitWithAck(
                first,
                'challenge:score',
                {
                    round_id:
                        101,

                    assignment_id:
                        201,

                    event_key:
                        'lease-score-1',

                    delta:
                        25,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        token
                }
            );

        assert.equal(
            score.success,
            true
        );

        assert.equal(
            score.resulting_score,
            25
        );

        await connect(
            second
        );

        const collision =
            await emitWithAck(
                second,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-B002'
                }
            );

        assert.equal(
            collision.success,
            false
        );

        assert.equal(
            collision.code,
            'CONTROLLER_DEVICE_IN_USE'
        );

        const wrongDeviceScore =
            await emitWithAck(
                second,
                'challenge:score',
                {
                    round_id:
                        101,

                    assignment_id:
                        201,

                    event_key:
                        'lease-score-2',

                    delta:
                        10,

                    device_id:
                        'controller-device-B002',

                    lease_token:
                        token
                }
            );

        assert.equal(
            wrongDeviceScore.success,
            false
        );

        assert.equal(
            wrongDeviceScore.code,
            'CONTROLLER_DEVICE_MISMATCH'
        );

        assert.equal(
            context.calls.filter(
                call =>
                    call.name ===
                    'applyControllerScore'
            ).length,
            1
        );

        first.close();

        const reconnect =
            context.client(
                2
            );

        t.after(
            () => reconnect.close()
        );

        await connect(
            reconnect
        );

        const resumed =
            await emitWithAck(
                reconnect,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        token
                }
            );

        assert.equal(
            resumed.success,
            true
        );

        assert.equal(
            resumed.lease_resumed,
            true
        );

        assert.equal(
            resumed.lease_token,
            token
        );
    }
);

test(
    'round start is rejected without live controller leases and succeeds after lease acquisition',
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

        const member =
            context.client(
                2
            );

        t.after(
            () => {
                manager.close();
                member.close();
            }
        );

        await connect(
            manager
        );

        const blocked =
            await emitWithAck(
                manager,
                'challenge:round:start',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            blocked.success,
            false
        );

        assert.equal(
            blocked.code,
            'CONTROLLER_DEVICE_LEASES_NOT_READY'
        );

        assert.equal(
            context.calls.some(
                call =>
                    call.name ===
                    'startRound'
            ),
            false
        );

        await connect(
            member
        );

        const claim =
            await emitWithAck(
                member,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-A001'
                }
            );

        assert.equal(
            claim.success,
            true
        );

        const started =
            await emitWithAck(
                manager,
                'challenge:round:start',
                {
                    round_id:
                        101
                }
            );

        assert.equal(
            started.success,
            true
        );

        assert.equal(
            started.status,
            'active'
        );

        assert.equal(
            context.calls.filter(
                call =>
                    call.name ===
                    'startRound'
            ).length,
            1
        );
    }
);

test(
    'self-release requires current device lease and invalidates subsequent score ownership',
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

        await connect(
            member
        );

        const claim =
            await emitWithAck(
                member,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-A001'
                }
            );

        const released =
            await emitWithAck(
                member,
                'challenge:controller:release-self',
                {
                    round_id:
                        101,

                    assignment_id:
                        201,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        claim.lease_token
                }
            );

        assert.equal(
            released.success,
            true
        );

        assert.equal(
            released.released,
            true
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
                        'after-release',

                    delta:
                        5,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        claim.lease_token
                }
            );

        assert.equal(
            score.success,
            false
        );

        assert.equal(
            score.code,
            'CONTROLLER_LEASE_NOT_ACTIVE'
        );
    }
);

test(
    'existing controller can reacquire its device lease after reconnect without repeating controller assignment',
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
                2
            );

        t.after(
            () => first.close()
        );

        await connect(
            first
        );

        const claim =
            await emitWithAck(
                first,
                'challenge:controller:claim',
                {
                    round_id:
                        101,

                    device_id:
                        'controller-device-A001'
                }
            );

        assert.equal(
            claim.success,
            true
        );

        assert.equal(
            claim.assignment_id,
            201
        );

        const originalToken =
            claim.lease_token;

        const claimsBeforeReconnect =
            context.calls.filter(
                call =>
                    call.name ===
                    'claimController'
            ).length;

        assert.equal(
            claimsBeforeReconnect,
            1
        );

        first.close();

        const reconnect =
            context.client(
                2
            );

        t.after(
            () => reconnect.close()
        );

        await connect(
            reconnect
        );

        const reacquired =
            await emitWithAck(
                reconnect,
                'challenge:controller:lease-acquire',
                {
                    assignment_id:
                        201,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        originalToken
                }
            );

        assert.equal(
            reacquired.success,
            true
        );

        assert.equal(
            reacquired.assignment_id,
            201
        );

        assert.equal(
            reacquired.lease_resumed,
            true
        );

        assert.equal(
            reacquired.lease_token,
            originalToken
        );

        const claimsAfterReconnect =
            context.calls.filter(
                call =>
                    call.name ===
                    'claimController'
            ).length;

        assert.equal(
            claimsAfterReconnect,
            1
        );

        const score =
            await emitWithAck(
                reconnect,
                'challenge:score',
                {
                    round_id:
                        101,

                    assignment_id:
                        201,

                    event_key:
                        'reconnect-score-1',

                    delta:
                        5,

                    device_id:
                        'controller-device-A001',

                    lease_token:
                        reacquired
                            .lease_token
                }
            );

        assert.equal(
            score.success,
            true
        );

        assert.equal(
            score.resulting_score,
            25
        );
    }
);
