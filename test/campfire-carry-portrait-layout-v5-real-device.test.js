const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function source(file) {
    return fs.readFileSync(
        path.join(ROOT, file),
        'utf8'
    );
}

const html =
    source('public/index.html');

const css =
    source(
        'public/css/portal-portrait-polish.css'
    );

const portrait =
    source(
        'public/js/campfire-carry-portrait.js'
    );

const immersive =
    source(
        'public/js/campfire-challenge-immersive.js'
    );

const sw =
    source('public/sw.js');

test(
    'V5 publishes portrait assets and immersive v7 while keeping SW v119',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=14/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=14/
        );

        assert.match(
            html,
            /campfire-challenge-immersive\.js\?v=7/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=14/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=14/
        );

        assert.doesNotMatch(
            sw,
            /campfire-challenge-immersive\.js\?v=/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'Games list exits immersive presentation when Challenge experience is hidden',
    () => {
        assert.match(
            immersive,
            /REAL-DEVICE ROUTE GUARD V5/
        );

        assert.match(
            immersive,
            /const experienceVisible\s*=\s*challengeExperienceVisible\(\)/
        );

        assert.match(
            immersive,
            /state\.active[\s\S]*!experienceVisible[\s\S]*exitImmersive/
        );

        assert.match(
            immersive,
            /experienceVisible[\s\S]*eligible[\s\S]*!state\.active[\s\S]*enterImmersive/
        );
    }
);

test(
    'global portal header hides first name',
    () => {
        assert.match(
            portrait,
            /headerProfileFirstName/
        );

        assert.match(
            portrait,
            /label\.hidden\s*=\s*true/
        );

        assert.doesNotMatch(
            portrait,
            /label\.textContent\s*=\s*firstName/
        );

        assert.match(
            css,
            /#headerProfileFirstName\s*\{[\s\S]*display:\s*none\s*!important/
        );
    }
);

test(
    'Carry controller owns member first-name and role-row presentation',
    () => {
        assert.match(
            portrait,
            /CARRY PORTRAIT V5 — MEMBER IDENTITY PRESENTATION/
        );

        assert.match(
            portrait,
            /campfireCarryPortraitFirstName/
        );

        assert.match(
            portrait,
            /campfireCarryPortraitRoles/
        );

        assert.match(
            portrait,
            /owned\.roles\.forEach/
        );

        assert.match(
            portrait,
            /carry-portrait-player-role/
        );

        assert.match(
            portrait,
            /role\.hidden\s*=\s*true/
        );
    }
);

test(
    'actual Carry controller overrides the old tall mobile minimum height',
    () => {
        assert.match(
            css,
            /CARRY PORTRAIT V5 — REAL CONTROLLER PHONE GEOMETRY/
        );

        assert.match(
            css,
            /#campfireCarryFlameController:not\(\[hidden\]\)[\s\S]*min-height:\s*0\s*!important/
        );
    }
);

test(
    'real Carry viewport has explicit equal phone width and height',
    () => {
        assert.match(
            css,
            /\.carry-flame-viewport--controller[\s\S]*width:[\s\S]*calc\(100vw - 1\.4rem\)[\s\S]*height:[\s\S]*calc\(100vw - 1\.4rem\)/
        );

        assert.match(
            css,
            /#campfireCarryFlameControllerCanvas[\s\S]*width:\s*100%\s*!important[\s\S]*height:\s*100%\s*!important/
        );
    }
);

test(
    'legacy V6 geometry remains compatible with V12 final placement',
    () => {
        assert.match(
            css,
            /\.carry-flame-soul-note[\s\S]*grid-row:\s*3\s*!important/
        );

        assert.match(
            css,
            /\.carry-flame-gamepad[\s\S]*grid-row:\s*4\s*!important/
        );

        assert.match(
            css,
            /\.carry-flame-gamepad[\s\S]*position:\s*relative\s*!important/
        );
    }
);
