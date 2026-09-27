'use strict';

const childOfGod =
    require(
        './i-am-a-child-of-god'
    );

const carryTheFlame =
    require(
        './carry-the-flame'
    );

const MISSION_DEFINITIONS =
    Object.freeze([
        childOfGod,
        carryTheFlame
    ]);

const BY_ID =
    new Map();

const BY_GAME_KEY =
    new Map();

function validateMissionDefinition(
    mission
) {
    if (
        !mission
        ||
        typeof mission !== 'object'
    ) {
        throw new TypeError(
            'Campfire mission definition must be an object.'
        );
    }

    if (
        typeof mission.id !== 'string'
        ||
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/
            .test(
                mission.id
            )
    ) {
        throw new Error(
            'Campfire mission id is invalid.'
        );
    }

    if (
        typeof mission.gameKey !== 'string'
        ||
        !mission.gameKey.startsWith(
            'mission.'
        )
        ||
        mission.gameKey.length > 64
    ) {
        throw new Error(
            'Campfire mission gameKey is invalid.'
        );
    }

    if (
        typeof mission.canonicalDeclaration
            !== 'string'
        ||
        !mission.canonicalDeclaration.trim()
    ) {
        throw new Error(
            'Campfire mission canonical declaration is required.'
        );
    }

    if (
        !Array.isArray(
            mission.stages
        )
        ||
        mission.stages.length < 1
    ) {
        throw new Error(
            'Campfire mission requires at least one stage.'
        );
    }

    if (
        !Array.isArray(
            mission.sourceChallenges
        )
        ||
        mission.sourceChallenges.length < 1
    ) {
        throw new Error(
            'Campfire mission requires canonical source challenges.'
        );
    }

    if (
        !Array.isArray(
            mission.roundPlan
        )
        ||
        mission.roundPlan.length < 1
    ) {
        throw new Error(
            'Campfire mission requires at least one round.'
        );
    }

    const representatives =
        mission.representatives
        || {};

    const minimum =
        representatives
            .minimumPerCampfire;

    const preferred =
        representatives
            .preferredPerCampfire;

    const maximum =
        representatives
            .maximumPerCampfire;

    if (
        !Number.isInteger(
            minimum
        )
        ||
        !Number.isInteger(
            preferred
        )
        ||
        !Number.isInteger(
            maximum
        )
        ||
        minimum < 1
        ||
        minimum > preferred
        ||
        preferred > maximum
        ||
        maximum > 5
    ) {
        throw new Error(
            'Campfire mission representative policy is invalid.'
        );
    }

    if (
        !mission.scoring
        ||
        mission.scoring
            .separateFromLifePoints
            !== true
        ||
        mission.scoring
            .clientMayRequestScoreDelta
            !== false
    ) {
        throw new Error(
            'Campfire mission scoring must remain server-authoritative and separate from Life Points.'
        );
    }

    return mission;
}

for (
    const mission
    of MISSION_DEFINITIONS
) {
    validateMissionDefinition(
        mission
    );

    if (
        BY_ID.has(
            mission.id
        )
    ) {
        throw new Error(
            `Duplicate Campfire mission id: ${mission.id}`
        );
    }

    if (
        BY_GAME_KEY.has(
            mission.gameKey
        )
    ) {
        throw new Error(
            `Duplicate Campfire mission gameKey: ${mission.gameKey}`
        );
    }

    BY_ID.set(
        mission.id,
        mission
    );

    BY_GAME_KEY.set(
        mission.gameKey,
        mission
    );
}

function getMissionDefinition(
    identifier
) {
    if (
        typeof identifier !== 'string'
    ) {
        return null;
    }

    const normalized =
        identifier.trim();

    if (!normalized) {
        return null;
    }

    return (
        BY_ID.get(
            normalized
        )
        ||
        BY_GAME_KEY.get(
            normalized
        )
        ||
        null
    );
}

function listMissionDefinitions() {
    return [
        ...MISSION_DEFINITIONS
    ];
}

module.exports = {
    MISSION_DEFINITIONS,
    getMissionDefinition,
    listMissionDefinitions,
    validateMissionDefinition
};
