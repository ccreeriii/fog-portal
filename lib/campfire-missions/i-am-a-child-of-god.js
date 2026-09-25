'use strict';

const canonical =
    require(
        './i-am-a-child-of-god.content.json'
    );

function deepFreeze(value) {
    if (
        value === null
        ||
        typeof value !== 'object'
        ||
        Object.isFrozen(value)
    ) {
        return value;
    }

    for (
        const child
        of Object.values(value)
    ) {
        deepFreeze(child);
    }

    return Object.freeze(value);
}

const mission =
    deepFreeze({
        id:
            'i-am-a-child-of-god',

        gameKey:
            'mission.i-am-a-child-of-god',

        title:
            'I Am a Child of God',

        subtitle:
            'Know it. Declare it. Live it.',

        source: {
            game:
                canonical.sourceGame,

            gameType:
                canonical.sourceGameType,

            file:
                canonical.sourceFile,

            sha256:
                canonical.sourceSha256
        },

        formationGoal:
            'Repeated team play moves participants from recognition and sequencing to assisted recall and independent recall of the complete declaration.',

        canonicalDeclaration:
            canonical.canonicalDeclaration,

        stages:
            canonical.stages,

        sourceChallenges:
            canonical.challenges,

        representatives: {
            minimumPerCampfire:
                3,

            preferredPerCampfire:
                5,

            maximumPerCampfire:
                5,

            rotateBetweenRounds:
                true,

            rotationPriority:
                'unrepresented-first'
        },

        audienceParticipation: {
            campfirePulse:
                true,

            campfireHuddle:
                true,

            wholeCampfireDeclaration:
                true,

            passiveSpectatorMode:
                false
        },

        scoring: {
            firstAttemptCorrect:
                100,

            huddleCorrect:
                70,

            clueCorrect:
                50,

            maximumSpeedBonus:
                15,

            separateFromLifePoints:
                true,

            clientMayRequestScoreDelta:
                false
        },

        roundPlan: [
            {
                key:
                    'missing-flame',

                order:
                    1,

                title:
                    'Missing Flame',

                learningMode:
                    'recognition',

                controllerMode:
                    'official-answer',

                audienceMode:
                    'campfire-pulse'
            },

            {
                key:
                    'build-the-fire',

                order:
                    2,

                title:
                    'Build the Fire',

                learningMode:
                    'sequencing',

                controllerMode:
                    'cooperative-ordering',

                audienceMode:
                    'campfire-coaching'
            },

            {
                key:
                    'fire-or-fake',

                order:
                    3,

                title:
                    'Fire or Fake',

                learningMode:
                    'precise-recognition',

                controllerMode:
                    'official-answer',

                audienceMode:
                    'campfire-pulse'
            },

            {
                key:
                    'pass-the-flame',

                order:
                    4,

                title:
                    'Pass the Flame',

                learningMode:
                    'assisted-recall',

                controllerMode:
                    'randomized-relay',

                audienceMode:
                    'campfire-huddle'
            },

            {
                key:
                    'declaration-finale',

                order:
                    5,

                title:
                    'Declaration Finale',

                learningMode:
                    'progressive-recall',

                controllerMode:
                    'team-reconstruction',

                audienceMode:
                    'whole-campfire-declaration',

                masteryLevels: [
                    'word-bank',
                    'first-word-cues',
                    'stage-cues',
                    'no-cues'
                ]
            }
        ],

        plannedFlashFires: [
            'double-flame',
            'no-choices',
            'campfire-call',
            'switch',
            'memory-flash'
        ]
    });

module.exports =
    mission;
