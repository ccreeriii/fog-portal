'use strict';

const {
    Server
} =
    require('socket.io');

const ROOM_PREFIX =
    'campfire-challenge:';

class CampfireChallengeRealtimeError
    extends Error {
    constructor(
        message,
        code =
            'CAMPFIRE_CHALLENGE_REALTIME_ERROR',
        statusCode = 500
    ) {
        super(message);

        this.name =
            'CampfireChallengeRealtimeError';

        this.code =
            code;

        this.statusCode =
            statusCode;
    }
}

function get(
    database,
    sql,
    params = []
) {
    return new Promise(
        (resolve, reject) => {
            database.get(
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

function normalizePositiveInteger(
    value
) {
    const number =
        typeof value ===
        'number'
            ? value
            : (
                typeof value ===
                    'string' &&
                /^[1-9]\d*$/.test(
                    value
                )
            )
                ? Number(value)
                : NaN;

    return (
        Number.isSafeInteger(
            number
        ) &&
        number > 0
    )
        ? number
        : null;
}

function roomName(
    challengeId
) {
    const id =
        normalizePositiveInteger(
            challengeId
        );

    if (!id) {
        throw new CampfireChallengeRealtimeError(
            'Invalid Challenge ID.',
            'INVALID_CHALLENGE_ID',
            400
        );
    }

    return (
        ROOM_PREFIX +
        String(id)
    );
}

function normalizeAuth(
    auth
) {
    return {
        userId:
            normalizePositiveInteger(
                auth &&
                    auth.userId
            ),

        youthId:
            normalizePositiveInteger(
                auth &&
                    auth.youthId
            ),

        username:
            auth &&
            typeof auth.username ===
                'string'
                ? auth.username
                : null,

        permissions:
            auth &&
            Array.isArray(
                auth.permissions
            )
                ? [
                    ...auth.permissions
                ]
                : []
    };
}

async function authorizeChallengeAccess({
    database,
    challengeId,
    auth,
    isManager = false
}) {
    const id =
        normalizePositiveInteger(
            challengeId
        );

    if (!id) {
        throw new CampfireChallengeRealtimeError(
            'Invalid Challenge ID.',
            'INVALID_CHALLENGE_ID',
            400
        );
    }

    const normalized =
        normalizeAuth(
            auth
        );

    const challenge =
        await get(
            database,
            `SELECT
                id,
                title,
                status
             FROM
                campfire_challenges
             WHERE
                id = ?`,
            [
                id
            ]
        );

    if (!challenge) {
        throw new CampfireChallengeRealtimeError(
            'Challenge not found.',
            'CHALLENGE_NOT_FOUND',
            404
        );
    }

    if (
        challenge.status !==
        'lobby_open'
    ) {
        throw new CampfireChallengeRealtimeError(
            'This Challenge lobby is not open.',
            'LOBBY_NOT_OPEN',
            409
        );
    }

    if (isManager) {
        return {
            challenge,
            auth:
                normalized,
            isManager:
                true
        };
    }

    if (!normalized.youthId) {
        throw new CampfireChallengeRealtimeError(
            'A linked member account is required.',
            'MEMBER_ACCOUNT_REQUIRED',
            403
        );
    }

    const membership =
        await get(
            database,
            `SELECT
                m.group_id
             FROM
                campfire_challenge_teams t
             JOIN
                small_group_members m
               ON m.group_id =
                    t.campfire_id
             WHERE
                t.challenge_id = ?
                AND
                m.youth_id = ?
                AND
                m.status = 'Approved'
             LIMIT 1`,
            [
                challenge.id,
                normalized.youthId
            ]
        );

    if (!membership) {
        throw new CampfireChallengeRealtimeError(
            'Your Campfire is not participating in this Challenge.',
            'NOT_ELIGIBLE_FOR_CHALLENGE',
            403
        );
    }

    return {
        challenge,
        auth:
            normalized,
        isManager:
            false
    };
}

function socketError(
    error,
    fallbackCode =
        'CAMPFIRE_CHALLENGE_REALTIME_UNAVAILABLE'
) {
    const result =
        new Error(
            error &&
            error.message
                ? error.message
                : 'Unable to complete the realtime operation.'
        );

    result.data = {
        code:
            error &&
            typeof error.code ===
                'string'
                ? error.code
                : fallbackCode,

        status:
            error &&
            Number.isInteger(
                error.statusCode
            )
                ? error.statusCode
                : 500
    };

    return result;
}

function acknowledgementError(
    error
) {
    return {
        success:
            false,

        error:
            error &&
            error.message
                ? error.message
                : 'Unable to complete the realtime operation.',

        code:
            error &&
            typeof error.code ===
                'string'
                ? error.code
                : 'CAMPFIRE_CHALLENGE_REALTIME_UNAVAILABLE'
    };
}

function createCampfireChallengeRealtime({
    httpServer,
    database,
    engineService,
    deviceLeaseService,
    missionService,
    carryTheFlameService,
    authenticate,
    canManage =
        () => false
}) {
    if (!httpServer) {
        throw new TypeError(
            'An HTTP server is required'
        );
    }

    if (!database) {
        throw new TypeError(
            'A SQLite database is required'
        );
    }

    if (
        !engineService ||
        typeof engineService.getSnapshot !==
            'function'
    ) {
        throw new TypeError(
            'An authoritative Challenge engine service is required'
        );
    }

    if (
        !missionService ||
        typeof missionService.getPublicState !==
            'function' ||
        typeof missionService.submitChoice !==
            'function' ||
        typeof missionService.revealCurrentQuestion !==
            'function' ||
        typeof missionService.advanceQuestion !==
            'function'
    ) {
        throw new TypeError(
            'A Mission 01 Missing Flame service is required'
        );
    }

    if (
        carryTheFlameService &&
        (
            typeof carryTheFlameService.getPublicState !==
                'function' ||
            typeof carryTheFlameService.startStage !==
                'function' ||
            typeof carryTheFlameService.input !==
                'function' ||
            typeof carryTheFlameService.passFlame !==
                'function' ||
            typeof carryTheFlameService.tickActive !==
                'function'
        )
    ) {
        throw new TypeError(
            'A Mission 02 Carry the Flame service is required'
        );
    }

    if (
        !deviceLeaseService ||
        typeof deviceLeaseService.acquireLease !==
            'function' ||
        typeof deviceLeaseService.refreshLease !==
            'function' ||
        typeof deviceLeaseService.releaseOwnLease !==
            'function' ||
        typeof deviceLeaseService.forceReleaseLease !==
            'function' ||
        typeof deviceLeaseService.assertRoundLeasesReady !==
            'function'
    ) {
        throw new TypeError(
            'A controller device lease service is required'
        );
    }

    if (
        typeof authenticate !==
        'function'
    ) {
        throw new TypeError(
            'An authentication resolver is required'
        );
    }

    if (
        typeof canManage !==
        'function'
    ) {
        throw new TypeError(
            'A manager authorization resolver is required'
        );
    }

    const io =
        new Server(
            httpServer,
            {
                serveClient:
                    true,

                transports: [
                    'polling',
                    'websocket'
                ]
            }
        );

    let carrySimulationBusy =
        false;

    // Physics remains at 20 Hz, but a complete Challenge snapshot is much
    // heavier than one physics step. 10 Hz state publication is sufficient
    // for remote interpolation while local controller prediction renders at
    // the browser's animation-frame rate.
    const CARRY_SNAPSHOT_INTERVAL_MS = 100;
    const carryLastSnapshotAt =
        new Map();

    const validControllerAssignments =
        new Map();

    const carrySimulationTimer =
        carryTheFlameService
            ? setInterval(
                async () => {
                    if (carrySimulationBusy) {
                        return;
                    }

                    carrySimulationBusy =
                        true;

                    try {
                        const challengeIds =
                            await carryTheFlameService
                                .tickActive();

                        for (const challengeId of challengeIds) {
                            const timestamp =
                                Date.now();

                            const lastSnapshotAt =
                                carryLastSnapshotAt
                                    .get(challengeId) ||
                                0;

                            if (
                                timestamp -
                                    lastSnapshotAt <
                                CARRY_SNAPSHOT_INTERVAL_MS
                            ) {
                                continue;
                            }

                            carryLastSnapshotAt.set(
                                challengeId,
                                timestamp
                            );

                            await broadcastSnapshot(
                                challengeId,
                                { lightweightCarry: true }
                            );
                        }
                    } catch {
                        // A later tick or explicit sync can recover safely.
                    } finally {
                        carrySimulationBusy =
                            false;
                    }
                },
                50
            )
            : null;

    if (
        carrySimulationTimer &&
        typeof carrySimulationTimer.unref ===
            'function'
    ) {
        carrySimulationTimer.unref();
    }

    async function getAuthoritativeSnapshot(
        challengeId,
        { lightweightCarry = false } = {}
    ) {
        const snapshot =
            await engineService.getSnapshot(
                challengeId
            );

        validControllerAssignments.set(
            Number(challengeId),
            new Set(
                (Array.isArray(snapshot?.controllers)
                    ? snapshot.controllers
                    : [])
                    .map(controller => Number(controller.id))
                    .filter(Number.isSafeInteger)
            )
        );

        let mission = null;

        if (
            snapshot &&
            snapshot.round
        ) {
            mission =
                await missionService
                    .getPublicState(
                        snapshot.round,
                        snapshot.teams,
                        snapshot.controllers
                    );

            if (
                !mission &&
                carryTheFlameService
            ) {
                mission =
                    await carryTheFlameService
                        .getPublicState(
                            snapshot.round,
                            snapshot.teams,
                            snapshot.controllers
                        );
            }
        }

        if (
            lightweightCarry &&
            snapshot?.round?.game_key === 'mission.carry-the-flame' &&
            Array.isArray(snapshot.controllers)
        ) {
            snapshot.controllers = snapshot.controllers.map(controller => {
                const { name, profile_picture, campfire_name, ...dynamic } = controller;
                return dynamic;
            });
        }

        return {
            ...snapshot,
            mission
        };
    }

    async function subscribe(
        socket,
        challengeId
    ) {
        const auth =
            socket.data.auth;

        const manager =
            Boolean(
                await canManage(
                    auth
                )
            );

        const access =
            await authorizeChallengeAccess({
                database,
                challengeId,
                auth,
                isManager:
                    manager
            });

        const id =
            Number(
                access.challenge.id
            );

        const nextRoom =
            roomName(
                id
            );

        if (
            socket.data.challengeRoom &&
            socket.data.challengeRoom !==
                nextRoom
        ) {
            await socket.leave(
                socket.data.challengeRoom
            );
        }

        await socket.join(
            nextRoom
        );

        socket.data.challengeId =
            id;

        socket.data.challengeRoom =
            nextRoom;

        socket.data.canManage =
            manager;

        const snapshot =
            await getAuthoritativeSnapshot(
                id
            );

        const envelope = {
            challenge_id:
                id,

            can_manage:
                manager,

            snapshot
        };

        socket.emit(
            'challenge:snapshot',
            envelope
        );

        return envelope;
    }

    async function refreshSocketAccess(
        socket
    ) {
        if (
            !socket.data.challengeId
        ) {
            throw new CampfireChallengeRealtimeError(
                'Subscribe to a Challenge first.',
                'CHALLENGE_NOT_SUBSCRIBED',
                409
            );
        }

        const freshAuth =
            await authenticate(
                socket.request
            );

        if (!freshAuth) {
            throw new CampfireChallengeRealtimeError(
                'Authentication required.',
                'AUTHENTICATION_REQUIRED',
                401
            );
        }

        const normalized =
            normalizeAuth(
                freshAuth
            );

        const manager =
            Boolean(
                await canManage(
                    normalized
                )
            );

        await authorizeChallengeAccess({
            database,
            challengeId:
                socket.data.challengeId,
            auth:
                normalized,
            isManager:
                manager
        });

        socket.data.auth =
            normalized;

        socket.data.canManage =
            manager;

        return {
            auth:
                normalized,
            canManage:
                manager
        };
    }

    function requireManager(
        socket
    ) {
        if (
            !socket.data.canManage
        ) {
            throw new CampfireChallengeRealtimeError(
                'Challenge management permission is required.',
                'MANAGER_PERMISSION_REQUIRED',
                403
            );
        }
    }

    async function requireSubscribedRound(
        socket,
        roundId
    ) {
        const round =
            await engineService.getRound(
                roundId
            );

        if (
            Number(
                round.challenge_id
            ) !==
            Number(
                socket.data.challengeId
            )
        ) {
            throw new CampfireChallengeRealtimeError(
                'The round does not belong to the subscribed Challenge.',
                'CHALLENGE_CONTEXT_MISMATCH',
                403
            );
        }

        return round;
    }

    async function requireSubscribedAssignment(
        socket,
        assignmentId
    ) {
        const assignment =
            await engineService
                .getControllerAssignment(
                    assignmentId
                );

        if (
            Number(
                assignment.challenge_id
            ) !==
            Number(
                socket.data.challengeId
            )
        ) {
            throw new CampfireChallengeRealtimeError(
                'The controller assignment does not belong to the subscribed Challenge.',
                'CHALLENGE_CONTEXT_MISMATCH',
                403
            );
        }

        return assignment;
    }

    function requireControllerDeviceId(
        payload
    ) {
        const raw =
            payload &&
            payload.device_id;

        if (
            typeof raw !==
            'string'
        ) {
            throw new CampfireChallengeRealtimeError(
                'A valid controller device ID is required.',
                'INVALID_CONTROLLER_DEVICE_ID',
                400
            );
        }

        const deviceId =
            raw.trim();

        if (
            deviceId.length < 16 ||
            deviceId.length > 128 ||
            !/^[A-Za-z0-9._:-]+$/.test(
                deviceId
            )
        ) {
            throw new CampfireChallengeRealtimeError(
                'A valid controller device ID is required.',
                'INVALID_CONTROLLER_DEVICE_ID',
                400
            );
        }

        return deviceId;
    }

    async function requireControllerCommandContext(
        socket,
        payload
    ) {
        const round =
            await requireSubscribedRound(
                socket,
                payload && payload.round_id
            );

        const assignment =
            await requireSubscribedAssignment(
                socket,
                payload && payload.assignment_id
            );

        if (
            Number(assignment.round_id) !==
            Number(round.id)
        ) {
            throw new CampfireChallengeRealtimeError(
                'The controller assignment belongs to another round.',
                'ROUND_CONTEXT_MISMATCH',
                403
            );
        }

        const deviceId =
            requireControllerDeviceId(
                payload
            );

        await deviceLeaseService.refreshLease(
            assignment.id,
            socket.data.auth,
            {
                device_id: deviceId,
                lease_token:
                    payload && payload.lease_token
            }
        );

        return {
            round,
            assignment
        };
    }

    async function runMutation(
        socket,
        acknowledge,
        operation,
        {
            broadcast =
                true
        } = {}
    ) {
        const ack =
            typeof acknowledge ===
                'function'
                ? acknowledge
                : () => {};

        try {
            await refreshSocketAccess(
                socket
            );

            const payload =
                await operation();

            if (broadcast) {
                await broadcastSnapshot(
                    socket.data.challengeId
                );
            }

            ack({
                success:
                    true,
                ...payload
            });
        } catch (error) {
            ack(
                acknowledgementError(
                    error
                )
            );
        }
    }

    io.use(
        async (
            socket,
            next
        ) => {
            try {
                const auth =
                    await authenticate(
                        socket.request
                    );

                if (!auth) {
                    throw new CampfireChallengeRealtimeError(
                        'Authentication required.',
                        'AUTHENTICATION_REQUIRED',
                        401
                    );
                }

                socket.data.auth =
                    normalizeAuth(
                        auth
                    );

                next();
            } catch (error) {
                next(
                    socketError(
                        error,
                        'AUTHENTICATION_UNAVAILABLE'
                    )
                );
            }
        }
    );

    io.on(
        'connection',
        socket => {
            socket.on(
                'challenge:subscribe',
                async (
                    payload,
                    acknowledge
                ) => {
                    const ack =
                        typeof acknowledge ===
                            'function'
                            ? acknowledge
                            : () => {};

                    try {
                        const envelope =
                            await subscribe(
                                socket,
                                payload &&
                                    payload.challenge_id
                            );

                        ack({
                            success:
                                true,

                            challenge_id:
                                envelope.challenge_id,

                            can_manage:
                                envelope.can_manage
                        });
                    } catch (error) {
                        ack(
                            acknowledgementError(
                                error
                            )
                        );
                    }
                }
            );

            socket.on(
                'challenge:refresh',
                async acknowledge => {
                    const ack =
                        typeof acknowledge ===
                            'function'
                            ? acknowledge
                            : () => {};

                    try {
                        if (
                            !socket.data.challengeId
                        ) {
                            throw new CampfireChallengeRealtimeError(
                                'Subscribe to a Challenge first.',
                                'CHALLENGE_NOT_SUBSCRIBED',
                                409
                            );
                        }

                        const envelope =
                            await subscribe(
                                socket,
                                socket.data.challengeId
                            );

                        ack({
                            success:
                                true,

                            challenge_id:
                                envelope.challenge_id
                        });
                    } catch (error) {
                        ack(
                            acknowledgementError(
                                error
                            )
                        );
                    }
                }
            );

            socket.on(
                'challenge:round:create',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            const snapshot =
                                await engineService
                                    .createRound(
                                        socket.data
                                            .challengeId,
                                        {
                                            game_key:
                                                payload &&
                                                payload.game_key,

                                            duration_ms:
                                                payload &&
                                                payload.duration_ms
                                        },
                                        socket.data.auth
                                    );

                            return {
                                round_id:
                                    snapshot.round.id,

                                round_number:
                                    snapshot.round
                                        .round_number,

                                status:
                                    snapshot.round.status
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:claim',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            const result =
                                await engineService
                                    .claimController(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            const leaseResult =
                                await deviceLeaseService
                                    .acquireLease(
                                        result
                                            .assignment_id,
                                        socket.data.auth,
                                        {
                                            device_id:
                                                deviceId,

                                            lease_token:
                                                payload &&
                                                payload
                                                    .lease_token
                                        }
                                    );

                            return {
                                assignment_id:
                                    result
                                        .assignment_id,

                                slot_number:
                                    result
                                        .slot_number,

                                campfire_id:
                                    result
                                        .campfire_id,

                                already_assigned:
                                    Boolean(
                                        result
                                            .already_assigned
                                    ),

                                lease_token:
                                    leaseResult
                                        .lease_token,

                                lease_resumed:
                                    Boolean(
                                        leaseResult
                                            .resumed
                                    ),

                                lease_generation:
                                    leaseResult
                                        .lease
                                        .generation,

                                lease_expires_at_ms:
                                    leaseResult
                                        .lease
                                        .expires_at_ms
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:lease-acquire',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            await requireSubscribedAssignment(
                                socket,
                                payload &&
                                    payload
                                        .assignment_id
                            );

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            const leaseResult =
                                await deviceLeaseService
                                    .acquireLease(
                                        payload &&
                                            payload
                                                .assignment_id,
                                        socket.data.auth,
                                        {
                                            device_id:
                                                deviceId,

                                            lease_token:
                                                payload &&
                                                payload
                                                    .lease_token
                                        }
                                    );

                            return {
                                assignment_id:
                                    Number(
                                        payload &&
                                        payload
                                            .assignment_id
                                    ),

                                lease_token:
                                    leaseResult
                                        .lease_token,

                                lease_resumed:
                                    Boolean(
                                        leaseResult
                                            .resumed
                                    ),

                                lease_generation:
                                    leaseResult
                                        .lease
                                        .generation,

                                lease_expires_at_ms:
                                    leaseResult
                                        .lease
                                        .expires_at_ms
                            };
                        },
                        {
                            broadcast:
                                false
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:lease-refresh',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            await requireSubscribedAssignment(
                                socket,
                                payload &&
                                    payload
                                        .assignment_id
                            );

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            const lease =
                                await deviceLeaseService
                                    .refreshLease(
                                        payload &&
                                            payload
                                                .assignment_id,
                                        socket.data.auth,
                                        {
                                            device_id:
                                                deviceId,

                                            lease_token:
                                                payload &&
                                                payload
                                                    .lease_token
                                        }
                                    );

                            return {
                                assignment_id:
                                    lease
                                        .assignment_id,

                                lease_generation:
                                    lease
                                        .generation,

                                lease_expires_at_ms:
                                    lease
                                        .expires_at_ms
                            };
                        },
                        {
                            broadcast:
                                false
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:release-self',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            await requireSubscribedAssignment(
                                socket,
                                payload &&
                                    payload
                                        .assignment_id
                            );

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            const leaseRelease =
                                await deviceLeaseService
                                .releaseOwnLease(
                                    payload &&
                                        payload
                                            .assignment_id,
                                    socket.data.auth,
                                    {
                                        device_id:
                                            deviceId,

                                        lease_token:
                                            payload &&
                                            payload
                                                .lease_token
                                    }
                                );

                            const result =
                                leaseRelease.assignment_released
                                    ? {
                                        released: true,
                                        assignment_id:
                                            Number(
                                                payload &&
                                                payload.assignment_id
                                            )
                                    }
                                    : await engineService
                                    .releaseOwnController(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            return {
                                released:
                                    Boolean(
                                        result.released
                                    ),

                                assignment_id:
                                    result
                                        .assignment_id ||
                                    Number(
                                        payload &&
                                        payload
                                            .assignment_id
                                    )
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:assign',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            const result =
                                await engineService
                                    .assignController(
                                        payload &&
                                            payload.round_id,
                                        {
                                            campfire_id:
                                                payload &&
                                                payload
                                                    .campfire_id,

                                            youth_id:
                                                payload &&
                                                payload
                                                    .youth_id,

                                            slot_number:
                                                payload &&
                                                payload
                                                    .slot_number
                                        },
                                        socket.data.auth
                                    );

                            return {
                                assignment_id:
                                    result.assignment_id
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:controller:release',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedAssignment(
                                socket,
                                payload &&
                                    payload.assignment_id
                            );

                            await deviceLeaseService
                                .forceReleaseLease(
                                    payload &&
                                        payload
                                            .assignment_id,
                                    socket.data.auth
                                );

                            await engineService
                                .releaseController(
                                    payload &&
                                        payload
                                            .assignment_id,
                                    socket.data.auth
                                );

                            return {
                                released:
                                    true,

                                assignment_id:
                                    Number(
                                        payload &&
                                        payload
                                            .assignment_id
                                    )
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:round:start',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            await deviceLeaseService
                                .assertRoundLeasesReady(
                                    payload &&
                                        payload.round_id
                                );

                            const snapshot =
                                await engineService
                                    .startRound(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            return {
                                status:
                                    snapshot.round.status
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:round:pause',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            const snapshot =
                                await engineService
                                    .pauseRound(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            return {
                                status:
                                    snapshot.round.status
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:round:resume',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            const snapshot =
                                await engineService
                                    .resumeRound(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            return {
                                status:
                                    snapshot.round.status
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:round:complete',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            const snapshot =
                                await engineService
                                    .completeRound(
                                        payload &&
                                            payload.round_id,
                                        socket.data.auth
                                    );

                            return {
                                status:
                                    snapshot.round.status
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission01:missing-flame:submit',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload &&
                                        payload.round_id
                                );

                            const assignment =
                                await requireSubscribedAssignment(
                                    socket,
                                    payload &&
                                        payload.assignment_id
                                );

                            if (
                                Number(
                                    assignment.round_id
                                ) !==
                                Number(
                                    round.id
                                )
                            ) {
                                throw new CampfireChallengeRealtimeError(
                                    'The controller assignment belongs to another round.',
                                    'ROUND_CONTEXT_MISMATCH',
                                    403
                                );
                            }

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            await deviceLeaseService
                                .refreshLease(
                                    assignment.id,
                                    socket.data.auth,
                                    {
                                        device_id:
                                            deviceId,

                                        lease_token:
                                            payload &&
                                            payload
                                                .lease_token
                                    }
                                );

                            const result =
                                await missionService
                                    .submitChoice(
                                        round,
                                        {
                                            assignment_id:
                                                assignment.id,

                                            choice_index:
                                                payload &&
                                                payload
                                                    .choice_index
                                        },
                                        socket.data.auth
                                    );

                            return {
                                duplicate:
                                    Boolean(
                                        result.duplicate
                                    ),

                                locked:
                                    true,

                                question_index:
                                    Number(
                                        result
                                            .question_index
                                    ),

                                campfire_id:
                                    Number(
                                        result
                                            .campfire_id
                                    ),

                                auto_revealed:
                                    Boolean(
                                        result
                                            .auto_revealed
                                    )
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission01:missing-flame:reveal',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload &&
                                        payload.round_id
                                );

                            const result =
                                await missionService
                                    .revealCurrentQuestion(
                                        round
                                    );

                            return {
                                already_revealed:
                                    Boolean(
                                        result
                                            .already_revealed
                                    ),

                                question_index:
                                    Number(
                                        result
                                            .question_index
                                    )
                            };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission01:missing-flame:next',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(
                                socket
                            );

                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload &&
                                        payload.round_id
                                );

                            return missionService
                                .advanceQuestion(
                                    round
                                );
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:start-stage',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);

                            let round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            if (round.status === 'setup') {
                                await deviceLeaseService
                                    .assertRoundLeasesReady(
                                        round.id
                                    );

                                const snapshot =
                                    await engineService.startRound(
                                        round.id,
                                        socket.data.auth
                                    );

                                round = snapshot.round;
                            }

                            return carryTheFlameService
                                .startStage(round);
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:input',
                async (
                    payload,
                    acknowledge
                ) => {
                    const ack =
                        typeof acknowledge ===
                            'function'
                            ? acknowledge
                            : () => {};

                    try {
                        /*
                         * Game controls bypass the generic mutation wrapper.
                         *
                         * The socket was authenticated at connection time and
                         * authorized when it subscribed. Controller ownership
                         * and lease validity are established once, then cached
                         * for the short live-game session.
                         */
                        const deviceId =
                            requireControllerDeviceId(
                                payload
                            );

                        const leaseToken =
                            payload &&
                            typeof payload.lease_token ===
                                'string'
                                ? payload.lease_token
                                : '';

                        let context =
                            socket.data
                                .carryInputContext ||
                            null;

                        const cacheMatches =
                            Boolean(
                                context &&
                                validControllerAssignments
                                    .get(Number(socket.data.challengeId))
                                    ?.has(Number(context.assignment?.id)) &&
                                Number(
                                    context.round &&
                                    context.round.id
                                ) ===
                                    Number(
                                        payload &&
                                        payload.round_id
                                    ) &&
                                Number(
                                    context.assignment &&
                                    context.assignment.id
                                ) ===
                                    Number(
                                        payload &&
                                        payload.assignment_id
                                    ) &&
                                context.device_id ===
                                    deviceId &&
                                context.lease_token ===
                                    leaseToken
                            );

                        if (!cacheMatches) {
                            const validated =
                                await requireControllerCommandContext(
                                    socket,
                                    payload
                                );

                            context = {
                                ...validated,

                                device_id:
                                    deviceId,

                                lease_token:
                                    leaseToken,

                                validated_at_ms:
                                    Date.now(),

                                refresh_in_flight:
                                    false
                            };

                            socket.data
                                .carryInputContext =
                                context;
                        } else if (
                            Date.now() -
                                Number(
                                    context
                                        .validated_at_ms ||
                                    0
                                ) >=
                                    15000 &&
                            !context
                                .refresh_in_flight
                        ) {
                            /*
                             * Revalidate authentication, Challenge access and
                             * controller lease away from the control hot path.
                             */
                            context.refresh_in_flight =
                                true;

                            void (async () => {
                                try {
                                    await refreshSocketAccess(
                                        socket
                                    );

                                    const refreshed =
                                        await requireControllerCommandContext(
                                            socket,
                                            payload
                                        );

                                    if (
                                        socket.data
                                            .carryInputContext ===
                                        context
                                    ) {
                                        socket.data
                                            .carryInputContext = {
                                            ...context,
                                            ...refreshed,

                                            validated_at_ms:
                                                Date.now(),

                                            refresh_in_flight:
                                                false
                                        };
                                    }
                                } catch {
                                    if (
                                        socket.data
                                            .carryInputContext ===
                                        context
                                    ) {
                                        socket.data
                                            .carryInputContext =
                                            null;
                                    }
                                }
                            })();
                        }

                        const normalizedPayload = {
                            ...payload,

                            assignment_id:
                                context.assignment.id
                        };

                        const result =
                            typeof carryTheFlameService
                                .realtimeInput ===
                                'function'
                                ? carryTheFlameService
                                    .realtimeInput(
                                        context.round,
                                        context.assignment,
                                        normalizedPayload,
                                        socket.data.auth
                                    )
                                : await carryTheFlameService
                                    .input(
                                        context.round,
                                        normalizedPayload,
                                        socket.data.auth
                                    );

                        /*
                         * ACK immediately after the in-memory authority accepts
                         * the input. No snapshot generation and no movement DB
                         * persistence occur here.
                         */
                        ack({
                            success:
                                true,
                            ...result
                        });
                    } catch (error) {
                        ack(
                            acknowledgementError(
                                error
                            )
                        );
                    }
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:pass-flame',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            const context =
                                await requireControllerCommandContext(
                                    socket,
                                    payload
                                );

                            return carryTheFlameService.passFlame(
                                context.round,
                                {
                                    ...payload,
                                    assignment_id:
                                        context.assignment.id
                                },
                                socket.data.auth
                            );
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:role-action',
                (payload, acknowledge) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            const context = await requireControllerCommandContext(socket, payload);
                            return carryTheFlameService.roleAction(
                                context.round,
                                { ...payload, assignment_id: context.assignment.id },
                                socket.data.auth
                            );
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:quick-signal',
                (payload, acknowledge) => {
                    runMutation(socket, acknowledge, async () => {
                        const allowed = new Set([
                            'Need Anchor!', 'Need Pathfinder!', 'Need Gatekeeper!',
                            'Need Relay!', 'Bring the Flame!', 'Ready here!'
                        ]);
                        const signal = typeof payload?.signal === 'string' ? payload.signal : '';
                        if (!allowed.has(signal)) {
                            throw new CampfireChallengeRealtimeError('Invalid cooperation request.', 'CARRY_FLAME_SIGNAL_INVALID', 400);
                        }
                        const now = Date.now();
                        if (now - Number(socket.data.carrySignalAtMs || 0) < 1500) {
                            throw new CampfireChallengeRealtimeError('Please wait before sending another request.', 'CARRY_FLAME_SIGNAL_RATE_LIMIT', 429);
                        }
                        const context = await requireControllerCommandContext(socket, payload);
                        socket.data.carrySignalAtMs = now;
                        io.to(socket.data.challengeRoom).emit('challenge:mission02:carry-flame:quick-signal', {
                            challenge_id: Number(context.round.challenge_id),
                            assignment_id: Number(context.assignment.id),
                            campfire_id: Number(context.assignment.campfire_id),
                            keeper_number: Number(context.assignment.slot_number),
                            signal,
                            sent_at_ms: now
                        });
                        return { accepted: true };
                    });
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:pause',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            await carryTheFlameService.pauseStage(round);
                            await engineService.pauseRound(
                                round.id,
                                socket.data.auth
                            );

                            return { paused: true };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:resume',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            await engineService.resumeRound(
                                round.id,
                                socket.data.auth
                            );
                            await carryTheFlameService.resumeStage(
                                {
                                    ...round,
                                    status: 'active'
                                }
                            );

                            return { resumed: true };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:reset-campfire',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);

                            if (!payload || payload.confirmed !== true) {
                                throw new CampfireChallengeRealtimeError(
                                    'Explicit reset confirmation is required.',
                                    'CARRY_FLAME_RESET_CONFIRMATION_REQUIRED',
                                    400
                                );
                            }

                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload.round_id
                                );

                            return carryTheFlameService.resetCampfire(
                                round,
                                payload.campfire_id
                            );
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:retry-stage',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);

                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            return carryTheFlameService.retryStage(
                                round
                            );
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:next-stage',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            return carryTheFlameService.nextStage(round);
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:complete',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            requireManager(socket);
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            await carryTheFlameService.completeMission(round);
                            await engineService.completeRound(
                                round.id,
                                socket.data.auth
                            );

                            return { complete: true };
                        }
                    );
                }
            );

            socket.on(
                'challenge:mission02:carry-flame:sync',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            const round =
                                await requireSubscribedRound(
                                    socket,
                                    payload && payload.round_id
                                );

                            await carryTheFlameService.getPublicState(
                                round,
                                []
                            );

                            return { synchronized: true };
                        }
                    );
                }
            );

            socket.on(
                'challenge:score',
                (
                    payload,
                    acknowledge
                ) => {
                    runMutation(
                        socket,
                        acknowledge,
                        async () => {
                            await requireSubscribedRound(
                                socket,
                                payload &&
                                    payload.round_id
                            );

                            await requireSubscribedAssignment(
                                socket,
                                payload &&
                                    payload.assignment_id
                            );

                            const deviceId =
                                requireControllerDeviceId(
                                    payload
                                );

                            await deviceLeaseService
                                .refreshLease(
                                    payload &&
                                        payload
                                            .assignment_id,
                                    socket.data.auth,
                                    {
                                        device_id:
                                            deviceId,

                                        lease_token:
                                            payload &&
                                            payload
                                                .lease_token
                                    }
                                );

                            const result =
                                await engineService
                                    .applyControllerScore(
                                        payload &&
                                            payload.round_id,
                                        {
                                            assignment_id:
                                                payload &&
                                                payload
                                                    .assignment_id,

                                            event_key:
                                                payload &&
                                                payload.event_key,

                                            delta:
                                                payload &&
                                                payload.delta
                                        },
                                        socket.data.auth
                                    );

                            return {
                                duplicate:
                                    Boolean(
                                        result.duplicate
                                    ),

                                event_id:
                                    result.event_id,

                                resulting_score:
                                    result
                                        .resulting_score
                            };
                        }
                    );
                }
            );

            socket.on(
                'disconnect',
                () => {
                    const challengeId =
                        socket.data &&
                        socket.data.challengeId;

                    if (!challengeId) {
                        return;
                    }

                    Promise.resolve()
                        .then(
                            () => engineService
                                .getSnapshot(challengeId)
                        )
                        .then(
                            snapshot =>
                                snapshot && snapshot.round
                                    ? carryTheFlameService
                                        .markDisconnected(
                                            snapshot.round,
                                            socket.data.auth
                                        )
                                    : null
                        )
                        .then(
                            result =>
                                result && result.marked
                                    ? broadcastSnapshot(challengeId)
                                    : null
                        )
                        .catch(
                            () => {}
                        );
                }
            );

            const handshakeChallengeId =
                socket.handshake &&
                socket.handshake.auth
                    ? socket.handshake
                        .auth
                        .challenge_id
                    : null;

            if (
                handshakeChallengeId !==
                    undefined &&
                handshakeChallengeId !==
                    null &&
                handshakeChallengeId !==
                    ''
            ) {
                subscribe(
                    socket,
                    handshakeChallengeId
                ).catch(
                    error => {
                        socket.emit(
                            'challenge:error',
                            acknowledgementError(
                                error
                            )
                        );
                    }
                );
            }
        }
    );

    async function broadcastSnapshot(
        challengeId,
        options = {}
    ) {
        const id =
            normalizePositiveInteger(
                challengeId
            );

        if (!id) {
            throw new CampfireChallengeRealtimeError(
                'Invalid Challenge ID.',
                'INVALID_CHALLENGE_ID',
                400
            );
        }

        const snapshot =
            await getAuthoritativeSnapshot(
                id,
                options
            );

        io
            .to(
                roomName(
                    id
                )
            )
            .emit(
                'challenge:snapshot',
                {
                    challenge_id:
                        id,
                    snapshot
                }
            );

        return snapshot;
    }

    async function broadcastLobbyMessageChanged(
        challengeId,
        messageId,
        changeType = 'created'
    ) {
        const id =
            normalizePositiveInteger(
                challengeId
            );

        const message =
            normalizePositiveInteger(
                messageId
            );

        if (!id || !message) {
            throw new CampfireChallengeRealtimeError(
                'Invalid Challenge chat event.',
                'INVALID_CHALLENGE_CHAT_EVENT',
                400
            );
        }

        io.to(roomName(id)).emit(
            'challenge:lobby-message-changed',
            {
                challenge_id: id,
                message_id: message,
                change_type: String(changeType || 'updated')
            }
        );

        return true;
    }

    async function broadcastChallengeAborted(
        challengeId
    ) {
        const id =
            normalizePositiveInteger(
                challengeId
            );

        if (!id) {
            throw new CampfireChallengeRealtimeError(
                'Invalid Challenge ID.',
                'INVALID_CHALLENGE_ID',
                400
            );
        }

        const snapshot =
            await getAuthoritativeSnapshot(
                id
            );

        const room =
            roomName(
                id
            );

        io.to(room).emit(
            'challenge:snapshot',
            {
                challenge_id: id,
                snapshot
            }
        );

        io.to(room).emit(
            'challenge:aborted',
            {
                challenge_id: id,
                status: 'cancelled'
            }
        );

        const sockets =
            await io.in(room).fetchSockets();

        for (const socket of sockets) {
            await socket.leave(room);
            if (socket.data) {
                socket.data.challengeId = null;
                socket.data.challengeRoom = null;
                socket.data.canManage = false;
            }
        }

        return snapshot;
    }

    function close() {
        if (carrySimulationTimer) {
            clearInterval(
                carrySimulationTimer
            );
        }

        return new Promise(
            resolve => {
                io.close(
                    () => resolve()
                );
            }
        );
    }

    return Object.freeze({
        io,
        roomName,
        broadcastSnapshot,
        broadcastLobbyMessageChanged,
        broadcastChallengeAborted,
        close
    });
}

module.exports = Object.freeze({
    ROOM_PREFIX,
    CampfireChallengeRealtimeError,
    normalizePositiveInteger,
    roomName,
    authorizeChallengeAccess,
    createCampfireChallengeRealtime
});
