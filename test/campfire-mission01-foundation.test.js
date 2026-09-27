'use strict';

const assert =
    require(
        'node:assert/strict'
    );

const crypto =
    require(
        'node:crypto'
    );

const fs =
    require(
        'node:fs'
    );

const path =
    require(
        'node:path'
    );

const test =
    require(
        'node:test'
    );

const mission =
    require(
        '../lib/campfire-missions/i-am-a-child-of-god'
    );

const {
    getMissionDefinition,
    listMissionDefinitions
} =
    require(
        '../lib/campfire-missions'
    );

const declarationQuestPath =
    path.join(
        __dirname,
        '..',
        'public',
        'js',
        'v15-declaration-quest.js'
    );

function extractDeclarationQuestSource() {
    const source =
        fs.readFileSync(
            declarationQuestPath,
            'utf8'
        );

    const match =
        source.match(
            /CANONICAL_DECLARATION:\s*`([\s\S]*?)`,\s*\n\s*STAGES:/
        );

    assert.ok(
        match,
        'Declaration Quest canonical declaration must remain discoverable.'
    );

    return {
        source,
        declaration:
            match[1]
    };
}

test(
    'Mission 01 is registered by stable id and game key',
    () => {
        assert.equal(
            mission.id,
            'i-am-a-child-of-god'
        );

        assert.equal(
            mission.gameKey,
            'mission.i-am-a-child-of-god'
        );

        assert.equal(
            getMissionDefinition(
                mission.id
            ),
            mission
        );

        assert.equal(
            getMissionDefinition(
                mission.gameKey
            ),
            mission
        );

        const definitions =
            listMissionDefinitions();

        assert.equal(
            definitions[0],
            mission
        );

        assert.ok(
            definitions.includes(
                mission
            )
        );
    }
);

test(
    'Mission 01 canonical declaration stays byte-for-byte aligned with Declaration Quest',
    () => {
        const {
            source,
            declaration
        } =
            extractDeclarationQuestSource();

        assert.equal(
            declaration,
            mission
                .canonicalDeclaration
        );

        const digest =
            crypto
                .createHash(
                    'sha256'
                )
                .update(
                    source
                )
                .digest(
                    'hex'
                );

        assert.equal(
            digest,
            mission
                .source
                .sha256
        );

        assert.equal(
            mission
                .source
                .game,
            'Declaration Quest'
        );
    }
);

test(
    'Mission 01 preserves five canonical formation stages and ten source challenges',
    () => {
        assert.equal(
            mission
                .stages
                .length,
            5
        );

        assert.equal(
            mission
                .sourceChallenges
                .length,
            10
        );

        assert.deepEqual(
            mission
                .stages
                .map(
                    stage =>
                        stage.title
                ),
            [
                'IDENTITY',
                'PURPOSE & STRENGTH',
                "GOD'S GOODNESS",
                'HEALING & STRENGTH',
                'DECLARATION FINALE'
            ]
        );

        for (
            const challenge
            of mission
                .sourceChallenges
        ) {
            assert.ok(
                Number.isInteger(
                    challenge.stage
                )
            );

            assert.ok(
                challenge.stage >= 0
                &&
                challenge.stage < 5
            );

            assert.equal(
                typeof challenge.prompt,
                'string'
            );

            assert.ok(
                challenge.prompt.trim()
            );

            assert.equal(
                typeof challenge.answer,
                'string'
            );

            assert.ok(
                challenge.answer.trim()
            );

            assert.ok(
                Array.isArray(
                    challenge.choices
                )
            );

            assert.ok(
                challenge.choices.includes(
                    challenge.answer
                )
            );
        }
    }
);

test(
    'Mission 01 uses three-to-five controllers with five preferred and round rotation enabled',
    () => {
        assert.equal(
            mission
                .representatives
                .minimumPerCampfire,
            3
        );

        assert.equal(
            mission
                .representatives
                .preferredPerCampfire,
            5
        );

        assert.equal(
            mission
                .representatives
                .maximumPerCampfire,
            5
        );

        assert.equal(
            mission
                .representatives
                .rotateBetweenRounds,
            true
        );

        assert.equal(
            mission
                .representatives
                .rotationPriority,
            'unrepresented-first'
        );
    }
);

test(
    'Mission 01 round plan keeps the whole Campfire actively involved',
    () => {
        assert.deepEqual(
            mission
                .roundPlan
                .map(
                    round =>
                        round.key
                ),
            [
                'missing-flame',
                'build-the-fire',
                'fire-or-fake',
                'pass-the-flame',
                'declaration-finale'
            ]
        );

        assert.equal(
            mission
                .audienceParticipation
                .campfirePulse,
            true
        );

        assert.equal(
            mission
                .audienceParticipation
                .campfireHuddle,
            true
        );

        assert.equal(
            mission
                .audienceParticipation
                .wholeCampfireDeclaration,
            true
        );

        assert.equal(
            mission
                .audienceParticipation
                .passiveSpectatorMode,
            false
        );

        assert.equal(
            mission
                .roundPlan[0]
                .audienceMode,
            'campfire-pulse'
        );

        assert.equal(
            mission
                .roundPlan[3]
                .audienceMode,
            'campfire-huddle'
        );

        assert.equal(
            mission
                .roundPlan[4]
                .audienceMode,
            'whole-campfire-declaration'
        );
    }
);

test(
    'Mission 01 scoring remains server-authoritative and isolated from Life Points',
    () => {
        assert.equal(
            mission
                .scoring
                .separateFromLifePoints,
            true
        );

        assert.equal(
            mission
                .scoring
                .clientMayRequestScoreDelta,
            false
        );

        assert.equal(
            mission
                .scoring
                .firstAttemptCorrect,
            100
        );

        assert.equal(
            mission
                .scoring
                .huddleCorrect,
            70
        );

        assert.equal(
            mission
                .scoring
                .clueCorrect,
            50
        );

        assert.ok(
            mission
                .scoring
                .maximumSpeedBonus
            <
            mission
                .scoring
                .firstAttemptCorrect
        );
    }
);

test(
    'Mission 01 definition is immutable at runtime',
    () => {
        assert.equal(
            Object.isFrozen(
                mission
            ),
            true
        );

        assert.equal(
            Object.isFrozen(
                mission
                    .roundPlan
            ),
            true
        );

        assert.equal(
            Object.isFrozen(
                mission
                    .sourceChallenges
            ),
            true
        );

        assert.equal(
            Object.isFrozen(
                mission
                    .representatives
            ),
            true
        );
    }
);
