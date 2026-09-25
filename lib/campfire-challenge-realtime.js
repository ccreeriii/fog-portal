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
            await engineService.getSnapshot(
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
            await engineService.getSnapshot(
                id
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

    function close() {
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
