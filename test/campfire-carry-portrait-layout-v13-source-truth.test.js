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
    file =>
        fs.readFileSync(
            path.join(
                ROOT,
                file
            ),
            'utf8'
        );

const portrait =
    read(
        'public/js/campfire-carry-portrait.js'
    );

const css =
    read(
        'public/css/portal-portrait-polish.css'
    );

const html =
    read(
        'public/index.html'
    );

const sw =
    read(
        'public/sw.js'
    );

test(
    'V13 publication is coherent',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=13/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=13/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=13/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=13/
        );

        assert.match(
            sw,
            /fog-portal-v119/
        );
    }
);

test(
    'Mission Note is no longer initially created after game viewport',
    () => {
        assert.doesNotMatch(
            portrait,
            /viewport\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*note\s*\)/
        );

        assert.match(
            portrait,
            /V13 SOURCE OF TRUTH/
        );

        assert.match(
            portrait,
            /missionHeader\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*note\s*\)/
        );
    }
);

test(
    'controller badges are no longer initially created beside Campfire name',
    () => {
        assert.doesNotMatch(
            portrait,
            /campfire\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*badges\s*\)/
        );

        assert.match(
            portrait,
            /memberControls\.appendChild\(\s*badges\s*\)/
        );
    }
);

test(
    'V13 physically enforces Header Mission Game Controls Signals',
    () => {
        assert.match(
            portrait,
            /carry-portrait-v13-final-layout/
        );

        assert.match(
            portrait,
            /header\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*note\s*\)/
        );

        assert.match(
            portrait,
            /note\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*viewport\s*\)/
        );

        assert.match(
            portrait,
            /viewport\.insertAdjacentElement\(\s*['"]afterend['"]\s*,\s*gamepad\s*\)/
        );
    }
);

test(
    'V13 footer is left identity status and right actions badges',
    () => {
        assert.match(
            portrait,
            /grid-template-areas[\s\S]*"identity actions" "status badges"/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'identity'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'actions'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'status'/
        );

        assert.match(
            portrait,
            /'grid-area',[\s\S]*'badges'/
        );
    }
);

test(
    'V13 footer receives final fallback CSS',
    () => {
        assert.match(
            css,
            /CARRY PORTRAIT V13 — SOURCE-OF-TRUTH FINAL LAYOUT/
        );

        assert.match(
            css,
            /carry-portrait-v13-footer/
        );

        assert.match(
            css,
            /"identity actions"[\s\S]*"status badges"/
        );
    }
);
