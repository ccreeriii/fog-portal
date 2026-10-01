const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

function source(relativePath) {
    return fs.readFileSync(
        path.join(root, relativePath),
        'utf8'
    );
}

const html =
    source('public/index.html');

const physics =
    source(
        'lib/campfire-missions/carry-the-flame-physics.js'
    );

const mission =
    source(
        'lib/campfire-missions/carry-the-flame.js'
    );

const portraitCss =
    source(
        'public/css/portal-portrait-polish.css'
    );

test(
    'portrait redesign preserves accepted Carry physics',
    () => {
        assert.match(
            mission,
            /const KEEPER_BODY_SIZE = 96;/
        );

        assert.match(
            physics,
            /const PLAYER_WIDTH = 96;/
        );

        assert.match(
            physics,
            /const PLAYER_HEIGHT = 96;/
        );

        assert.match(
            physics,
            /const JUMP_IMPULSE = 960;/
        );

        assert.match(
            physics,
            /const GRAVITY = 1800;/
        );

        assert.match(
            physics,
            /const PASS_RANGE = 267;/
        );
    }
);

test(
    'Stage 3 accepted cooperation barrier remains intact',
    () => {
        assert.match(
            mission,
            /id:\s*['"]flame-arch['"][\s\S]{0,160}?x:\s*1320[\s\S]{0,80}?y:\s*520[\s\S]{0,80}?width:\s*40[\s\S]{0,80}?height:\s*300/
        );
    }
);

test(
    'existing Carry runtime remains v14 while portrait presentation is layered separately',
    () => {
        assert.match(
            html,
            /campfire-carry-flame\.js\?v=14/
        );

        assert.match(
            html,
            /campfire-carry-landscape\.css\?v=4/
        );

        assert.match(
            html,
            /portal-portrait-polish\.css\?v=15/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=15/
        );
    }
);

test(
    'portrait presentation keeps the game viewport as the dominant mobile surface',
    () => {
        assert.match(
            portraitCss,
            /width:\s*min\(100%,\s*34rem\)/
        );

        assert.match(
            portraitCss,
            /aspect-ratio:\s*1\s*\/\s*1/
        );

        assert.match(
            portraitCss,
            /max-height:\s*none/
        );
    }
);
