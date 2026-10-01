const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const read =
    rel =>
        fs.readFileSync(
            path.join(
                ROOT,
                rel
            ),
            'utf8'
        );

const carry =
    read(
        'public/js/campfire-carry-flame.js'
    );

const portrait =
    read(
        'public/js/campfire-carry-portrait.js'
    );

const html =
    read(
        'public/index.html'
    );

test(
    'V16 publishes only changed JS assets',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=15/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=16/
        );

        assert.match(
            html,
            /campfire-carry-flame\.js\?v=15/
        );
    }
);

test(
    'player controller does not paint K slot labels',
    () => {
        assert.match(
            carry,
            /if\s*\(\s*!controllerView\s*\)[\s\S]*ctx\.fillText\(\s*`K\$\{keeper\.slot_number\}`/
        );

        assert.match(
            carry,
            /if\s*\(\s*!controllerView\s*\)[\s\S]*ctx\.fillText\(\s*`\$\{theme\.symbol\s*\|\|\s*''\}\s+K\$\{keeper\.slot_number\}`/
        );
    }
);

test(
    'Mission Note translates keeper IDs for players',
    () => {
        assert.match(
            carry,
            /function\s+keeperPlayerFacingName/
        );

        assert.match(
            carry,
            /function\s+humanizeKeeperReferenceMessage/
        );

        assert.match(
            carry,
            /const\s+playerFacingPrompt\s*=/
        );

        assert.match(
            carry,
            /You now carry/
        );

        assert.match(
            carry,
            /local\.identityCache/
        );
    }
);

test(
    'authoritative mission message remains unchanged',
    () => {
        assert.match(
            carry,
            /team\?\.state\?\.message/
        );
    }
);

test(
    'footer is slightly tighter without layout redesign',
    () => {
        assert.match(
            portrait,
            /setImportant\(\s*memberControls\s*,\s*['"]row-gap['"]\s*,\s*['"]1px['"]/
        );

        assert.match(
            portrait,
            /setImportant\(\s*memberControls\s*,\s*['"]margin['"]\s*,\s*['"]2px 3px 4px['"]/
        );

        assert.match(
            portrait,
            /setImportant\(\s*memberControls\s*,\s*['"]padding['"]\s*,\s*['"]4px 8px 5px['"]/
        );
    }
);

test(
    'accepted V15 long-press protection remains',
    () => {
        assert.match(
            portrait,
            /__carryPortraitLongPressGuardV15/
        );

        assert.match(
            portrait,
            /V14 SOURCE OF TRUTH/
        );
    }
);
