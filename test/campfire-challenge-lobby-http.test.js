'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root =
    path.resolve(__dirname, '..');

const server =
    fs.readFileSync(
        path.join(
            root,
            'server.js'
        ),
        'utf8'
    );

const migration =
    fs.readFileSync(
        path.join(
            root,
            'migrations',
            '20260925_campfire_challenge_phase2_lobby.sql'
        ),
        'utf8'
    );

test(
    'Phase 2 lobby routes preserve admin/member permission separation',
    () => {
        assert.match(
            server,
            /\/api\/admin\/campfire-challenges\/:id\/lobby\/open/
        );

        assert.match(
            server,
            /\/api\/admin\/campfire-challenges\/:id\/lobby\/close/
        );

        assert.match(
            server,
            /requireAllPermissions\(\[\s*'access_discipleship',\s*'edit_entries'\s*\]\)/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/lobby\/current/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/join/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/leave/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/ready/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/heartbeat/
        );

        assert.match(
            server,
            /\/api\/campfire-challenges\/:id\/lobby\/messages/
        );

        assert.match(
            server,
            /isCampfireChallengeLobbyManager/
        );

        assert.match(
            server,
            /MODERATE_CAMPFIRE_CHALLENGE_LOBBY_MESSAGE/
        );
    }
);

test(
    'Phase 2 migration creates session participation rather than Campfire membership',
    () => {
        assert.match(
            migration,
            /CREATE TABLE IF NOT EXISTS campfire_challenge_participants/
        );

        assert.match(
            migration,
            /CREATE TABLE IF NOT EXISTS campfire_challenge_lobby_messages/
        );

        assert.doesNotMatch(
            migration,
            /INSERT\s+INTO\s+small_group_members/i
        );

        assert.doesNotMatch(
            migration,
            /UPDATE\s+small_group_members/i
        );

        assert.doesNotMatch(
            migration,
            /DELETE\s+FROM\s+small_group_members/i
        );
    }
);
