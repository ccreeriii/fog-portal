'use strict';

const MISSION_ID =
    'carry-the-flame';

const MISSION_GAME_KEY =
    'mission.carry-the-flame';

const STAGE_DURATION_MS =
    90 * 1000;

const RECONNECT_GRACE_MS =
    10 * 1000;

const DIRECTIONS =
    Object.freeze({
        up:
            Object.freeze({
                x: 0,
                y: -1
            }),

        down:
            Object.freeze({
                x: 0,
                y: 1
            }),

        left:
            Object.freeze({
                x: -1,
                y: 0
            }),

        right:
            Object.freeze({
                x: 1,
                y: 0
            })
    });

function deepFreeze(value) {
    if (
        value === null ||
        typeof value !== 'object' ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    Object.values(value)
        .forEach(deepFreeze);

    return Object.freeze(value);
}

const STAGES =
    deepFreeze([
        {
            number: 1,
            key: 'carry-together',
            title: 'Carry Together',
            purpose: 'Move, position, and relay one shared Flame to the Beacon.',
            width: 9,
            height: 7,
            spawns: [
                { x: 1, y: 3 },
                { x: 5, y: 2 },
                { x: 2, y: 5 },
                { x: 6, y: 5 },
                { x: 1, y: 1 }
            ],
            walls: [
                { x: 3, y: 1 },
                { x: 3, y: 2 },
                { x: 3, y: 4 },
                { x: 3, y: 5 },
                { x: 5, y: 1 },
                { x: 5, y: 4 }
            ],
            plates: [],
            gates: [],
            relayEdges: [
                {
                    a: { x: 4, y: 2 },
                    b: { x: 5, y: 2 }
                }
            ],
            hazards: [],
            beacon: { x: 7, y: 3 }
        },
        {
            number: 2,
            key: 'open-the-way',
            title: 'Open the Way',
            purpose: 'Hold both pressure plates, relay the Flame, and open the linked gate.',
            width: 9,
            height: 7,
            spawns: [
                { x: 1, y: 3 },
                { x: 2, y: 1 },
                { x: 4, y: 3 },
                { x: 2, y: 5 },
                { x: 6, y: 5 }
            ],
            walls: [
                { x: 3, y: 2 },
                { x: 3, y: 4 },
                { x: 5, y: 2 },
                { x: 5, y: 4 }
            ],
            plates: [
                { id: 'plate-a', x: 2, y: 1 },
                { id: 'plate-b', x: 2, y: 5 }
            ],
            gates: [
                {
                    id: 'gate-a',
                    x: 5,
                    y: 3,
                    requiredPlateIds: [
                        'plate-a',
                        'plate-b'
                    ]
                }
            ],
            relayEdges: [
                {
                    a: { x: 3, y: 3 },
                    b: { x: 4, y: 3 }
                }
            ],
            hazards: [],
            beacon: { x: 7, y: 3 }
        },
        {
            number: 3,
            key: 'light-the-beacon',
            title: 'Light the Beacon',
            purpose: 'Coordinate plates, relay safely past hazards, and light the final Beacon.',
            width: 11,
            height: 7,
            spawns: [
                { x: 1, y: 3 },
                { x: 5, y: 3 },
                { x: 2, y: 1 },
                { x: 2, y: 5 },
                { x: 8, y: 5 }
            ],
            walls: [
                { x: 3, y: 2 },
                { x: 3, y: 4 },
                { x: 7, y: 2 },
                { x: 7, y: 4 },
                { x: 9, y: 2 },
                { x: 9, y: 4 }
            ],
            plates: [
                { id: 'plate-a', x: 2, y: 1 },
                { id: 'plate-b', x: 2, y: 5 }
            ],
            gates: [
                {
                    id: 'gate-a',
                    x: 7,
                    y: 3,
                    requiredPlateIds: [
                        'plate-a',
                        'plate-b'
                    ]
                }
            ],
            relayEdges: [
                {
                    a: { x: 4, y: 3 },
                    b: { x: 5, y: 3 }
                }
            ],
            hazards: [
                { x: 6, y: 2 },
                { x: 6, y: 4 }
            ],
            beacon: { x: 9, y: 3 }
        }
    ]);

function positionKey(position) {
    return `${Number(position.x)},${Number(position.y)}`;
}

function samePosition(left, right) {
    return Boolean(
        left &&
        right &&
        Number(left.x) === Number(right.x) &&
        Number(left.y) === Number(right.y)
    );
}

function adjacent(left, right) {
    if (!left || !right) {
        return false;
    }

    return (
        Math.abs(Number(left.x) - Number(right.x)) +
        Math.abs(Number(left.y) - Number(right.y))
    ) === 1;
}

function getStage(stageNumber) {
    const number =
        Number(stageNumber);

    return STAGES.find(
        stage => stage.number === number
    ) || null;
}

function normalizeAssignments(assignments) {
    if (!Array.isArray(assignments)) {
        return [];
    }

    return assignments
        .map(
            assignment => ({
                assignment_id:
                    Number(assignment.id || assignment.assignment_id),
                youth_id:
                    Number(assignment.youth_id),
                slot_number:
                    Number(assignment.slot_number)
            })
        )
        .filter(
            assignment =>
                Number.isSafeInteger(assignment.assignment_id) &&
                assignment.assignment_id > 0 &&
                Number.isSafeInteger(assignment.youth_id) &&
                assignment.youth_id > 0 &&
                Number.isSafeInteger(assignment.slot_number) &&
                assignment.slot_number >= 1 &&
                assignment.slot_number <= 5
        )
        .sort(
            (left, right) =>
                left.slot_number - right.slot_number
        );
}

function createInitialTeamState(
    stage,
    assignments
) {
    const normalizedStage =
        typeof stage === 'number'
            ? getStage(stage)
            : stage;

    if (!normalizedStage) {
        throw new TypeError(
            'A valid Carry the Flame stage is required.'
        );
    }

    const controllers =
        normalizeAssignments(assignments);

    if (
        controllers.length < 3 ||
        controllers.length > 5
    ) {
        throw new Error(
            'Carry the Flame requires 3–5 active controllers per Campfire.'
        );
    }

    const keepers =
        controllers.map(
            controller => {
                const spawn =
                    normalizedStage.spawns[
                        controller.slot_number - 1
                    ];

                if (!spawn) {
                    throw new Error(
                        'A Keeper spawn is missing for this controller slot.'
                    );
                }

                return {
                    ...controller,
                    x: spawn.x,
                    y: spawn.y,
                    safe_x: spawn.x,
                    safe_y: spawn.y,
                    disconnected_at_ms: null
                };
            }
        );

    const bearer =
        keepers[0];

    return {
        keepers,
        flame: {
            bearer_assignment_id:
                bearer.assignment_id,
            x: bearer.x,
            y: bearer.y
        }
    };
}

function cloneTeamState(state) {
    return {
        keepers:
            state.keepers.map(
                keeper => ({
                    ...keeper
                })
            ),
        flame: {
            ...state.flame
        }
    };
}

function plateIdsHeld(stage, state) {
    const occupied =
        new Set(
            state.keepers.map(positionKey)
        );

    return new Set(
        stage.plates
            .filter(
                plate =>
                    occupied.has(
                        positionKey(plate)
                    )
            )
            .map(plate => plate.id)
    );
}

function isGateOpen(stage, state, gate) {
    const held =
        plateIdsHeld(stage, state);

    return gate.requiredPlateIds.every(
        plateId => held.has(plateId)
    );
}

function relayEdgeBetween(stage, left, right) {
    return stage.relayEdges.find(
        edge =>
            (
                samePosition(edge.a, left) &&
                samePosition(edge.b, right)
            ) ||
            (
                samePosition(edge.b, left) &&
                samePosition(edge.a, right)
            )
    ) || null;
}

function stageConditionsSatisfied(stage, state) {
    return stage.gates.every(
        gate => isGateOpen(stage, state, gate)
    );
}

function moveKeeper({
    stage,
    state,
    assignmentId,
    direction
}) {
    const normalizedStage =
        typeof stage === 'number'
            ? getStage(stage)
            : stage;

    const delta =
        DIRECTIONS[direction];

    if (!normalizedStage || !delta) {
        return {
            accepted: false,
            reason: 'invalid-command',
            state
        };
    }

    const next =
        cloneTeamState(state);

    const keeper =
        next.keepers.find(
            item =>
                item.assignment_id === Number(assignmentId)
        );

    if (!keeper) {
        return {
            accepted: false,
            reason: 'keeper-not-found',
            state
        };
    }

    if (keeper.disconnected_at_ms !== null) {
        return {
            accepted: false,
            reason: 'keeper-frozen',
            state
        };
    }

    const destination = {
        x: keeper.x + delta.x,
        y: keeper.y + delta.y
    };

    if (
        destination.x < 0 ||
        destination.y < 0 ||
        destination.x >= normalizedStage.width ||
        destination.y >= normalizedStage.height
    ) {
        return {
            accepted: false,
            reason: 'map-boundary',
            state
        };
    }

    if (
        normalizedStage.walls.some(
            wall => samePosition(wall, destination)
        )
    ) {
        return {
            accepted: false,
            reason: 'wall',
            state
        };
    }

    const gate =
        normalizedStage.gates.find(
            item => samePosition(item, destination)
        );

    if (
        gate &&
        !isGateOpen(normalizedStage, next, gate)
    ) {
        return {
            accepted: false,
            reason: 'closed-gate',
            state
        };
    }

    if (
        next.keepers.some(
            item =>
                item.assignment_id !== keeper.assignment_id &&
                samePosition(item, destination)
        )
    ) {
        return {
            accepted: false,
            reason: 'keeper-occupied',
            state
        };
    }

    if (
        relayEdgeBetween(
            normalizedStage,
            keeper,
            destination
        )
    ) {
        return {
            accepted: false,
            reason: 'relay-gap',
            state
        };
    }

    keeper.x =
        destination.x;
    keeper.y =
        destination.y;
    keeper.safe_x =
        destination.x;
    keeper.safe_y =
        destination.y;

    const bearer =
        Number(
            next.flame.bearer_assignment_id
        ) === keeper.assignment_id;

    if (bearer) {
        next.flame.x =
            destination.x;
        next.flame.y =
            destination.y;
    }

    const hazard =
        bearer &&
        normalizedStage.hazards.some(
            tile => samePosition(tile, destination)
        );

    const completed =
        bearer &&
        samePosition(
            normalizedStage.beacon,
            destination
        ) &&
        stageConditionsSatisfied(
            normalizedStage,
            next
        );

    return {
        accepted: true,
        reason:
            hazard
                ? 'hazard'
                : completed
                    ? 'completed'
                    : 'moved',
        hazard,
        completed,
        state: next
    };
}

function performAction({
    stage,
    state,
    assignmentId
}) {
    const normalizedStage =
        typeof stage === 'number'
            ? getStage(stage)
            : stage;

    if (!normalizedStage) {
        return {
            accepted: false,
            reason: 'invalid-stage',
            state
        };
    }

    const next =
        cloneTeamState(state);

    const keeper =
        next.keepers.find(
            item =>
                item.assignment_id === Number(assignmentId)
        );

    if (!keeper || keeper.disconnected_at_ms !== null) {
        return {
            accepted: false,
            reason: keeper ? 'keeper-frozen' : 'keeper-not-found',
            state
        };
    }

    const bearer =
        Number(next.flame.bearer_assignment_id) ===
        keeper.assignment_id;

    if (bearer) {
        const teammate =
            next.keepers
                .filter(
                    item =>
                        item.assignment_id !== keeper.assignment_id &&
                        item.disconnected_at_ms === null &&
                        adjacent(keeper, item) &&
                        relayEdgeBetween(
                            normalizedStage,
                            keeper,
                            item
                        )
                )
                .sort(
                    (left, right) =>
                        left.slot_number - right.slot_number
                )[0];

        if (teammate) {
            next.flame.bearer_assignment_id =
                teammate.assignment_id;
            next.flame.x =
                teammate.x;
            next.flame.y =
                teammate.y;

            return {
                accepted: true,
                reason: 'flame-passed',
                recipient_assignment_id:
                    teammate.assignment_id,
                state: next
            };
        }
    }

    if (
        next.flame.bearer_assignment_id === null &&
        samePosition(next.flame, keeper)
    ) {
        next.flame.bearer_assignment_id =
            keeper.assignment_id;

        return {
            accepted: true,
            reason: 'flame-recovered',
            state: next
        };
    }

    return {
        accepted: false,
        reason: 'nothing-to-action',
        state
    };
}

function calculateStageScore({
    remainingMs,
    retryCount
}) {
    const remainingWholeSeconds =
        Math.max(
            0,
            Math.floor(Number(remainingMs) / 1000)
        );

    const retries =
        Math.max(
            0,
            Math.floor(Number(retryCount) || 0)
        );

    return Math.max(
        9000,
        10000 +
            (remainingWholeSeconds * 10) -
            (retries * 250)
    );
}

function rankResults(teams) {
    const sorted =
        (Array.isArray(teams) ? teams : [])
            .map(
                team => ({
                    ...team,
                    total_score:
                        Number(team.total_score || 0),
                    total_retries:
                        Number(team.total_retries || 0),
                    total_elapsed_ms:
                        Number(team.total_elapsed_ms || 0)
                })
            )
            .sort(
                (left, right) =>
                    (right.total_score - left.total_score) ||
                    (left.total_retries - right.total_retries) ||
                    (left.total_elapsed_ms - right.total_elapsed_ms) ||
                    Number(left.campfire_id) - Number(right.campfire_id)
            );

    const ranked = [];

    sorted.forEach(
        (team, index) => {
            const previous =
                ranked[index - 1];
            const tied =
                previous &&
                previous.total_score === team.total_score &&
                previous.total_retries === team.total_retries &&
                previous.total_elapsed_ms === team.total_elapsed_ms;

            ranked.push({
                ...team,
                rank:
                    tied
                        ? previous.rank
                        : index + 1,
                tied:
                    Boolean(tied)
            });
        }
    );

    if (
        ranked.length > 1 &&
        ranked[0].total_score === ranked[1].total_score &&
        ranked[0].total_retries === ranked[1].total_retries &&
        ranked[0].total_elapsed_ms === ranked[1].total_elapsed_ms
    ) {
        ranked[0].tied = true;
    }

    return ranked;
}

const mission =
    deepFreeze({
        id: MISSION_ID,
        gameKey: MISSION_GAME_KEY,
        title: 'Carry the Flame',
        subtitle: 'Together, we carry the light of Christ.',
        canonicalDeclaration:
            'Together, we carry the light of Christ.',
        formationGoal:
            'Campfires practice patient coordination, shared responsibility, and carrying Christ’s light together.',
        stages: STAGES,
        sourceChallenges:
            STAGES.map(
                stage => ({
                    key: stage.key,
                    title: stage.title,
                    prompt: stage.purpose,
                    response:
                        'Coordinate every Keeper and carry the shared Flame safely to the Beacon.'
                })
            ),
        representatives: {
            minimumPerCampfire: 3,
            preferredPerCampfire: 5,
            maximumPerCampfire: 5,
            rotateBetweenRounds: true,
            rotationPriority: 'unrepresented-first'
        },
        audienceParticipation: {
            campfireCoaching: true,
            passiveSpectatorMode: false
        },
        scoring: {
            completedStageBase: 10000,
            remainingWholeSecondBonus: 10,
            retryPenalty: 250,
            minimumCompletedStageScore: 9000,
            unfinishedStageScore: 0,
            separateFromLifePoints: true,
            clientMayRequestScoreDelta: false
        },
        roundPlan:
            STAGES.map(
                stage => ({
                    key: stage.key,
                    order: stage.number,
                    title: stage.title,
                    learningMode: 'cooperative-coordination',
                    controllerMode: 'keeper-grid-controls',
                    audienceMode: 'campfire-coaching'
                })
            ),
        stageDurationMs: STAGE_DURATION_MS,
        reconnectGraceMs: RECONNECT_GRACE_MS
    });

module.exports =
    Object.freeze({
        ...mission,
        MISSION_ID,
        MISSION_GAME_KEY,
        STAGE_DURATION_MS,
        RECONNECT_GRACE_MS,
        DIRECTIONS,
        STAGES,
        getStage,
        createInitialTeamState,
        moveKeeper,
        performAction,
        calculateStageScore,
        rankResults,
        stageConditionsSatisfied,
        isGateOpen,
        relayEdgeBetween
    });
