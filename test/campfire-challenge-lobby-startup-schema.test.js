'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repositoryRoot =
    path.resolve(__dirname, '..');

const serverSource =
    fs.readFileSync(
        path.join(repositoryRoot, 'server.js'),
        'utf8'
    );

test(
    'runtime startup ensures Campfire Challenge lobby schema before serving traffic',
    () => {
        assert.match(
            serverSource,
            /CampfireChallengeLobbyError,\s*ensureCampfireChallengeLobbySchema,\s*createCampfireChallengeLobbyService/
        );

        const migrationIndex =
            serverSource.indexOf(
                'await applyDeterministicRuntimeMigration();'
            );

        const lobbyIndex =
            serverSource.indexOf(
                'await ensureCampfireChallengeLobbySchema('
            );

        const engineIndex =
            serverSource.indexOf(
                'await CampfireChallengeEngine'
            );

        const listenIndex =
            serverSource.indexOf(
                'httpServer.listen('
            );

        assert.ok(
            migrationIndex >= 0,
            'deterministic migration startup call exists'
        );

        assert.ok(
            lobbyIndex > migrationIndex,
            'lobby schema runs after deterministic migration'
        );

        assert.ok(
            engineIndex > lobbyIndex,
            'lobby schema is ready before live engine startup'
        );

        assert.ok(
            listenIndex > lobbyIndex,
            'lobby schema is ready before HTTP starts'
        );
    }
);
