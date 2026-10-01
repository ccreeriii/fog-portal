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

const html = source('public/index.html');
const sw = source('public/sw.js');
const portraitCss =
    source(
        'public/css/portal-portrait-polish.css'
    );
const portraitJs =
    source(
        'public/js/campfire-carry-portrait.js'
    );

test(
    'Carry publishes portrait UX and retires the landscape runtime',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=13/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=13/
        );

        assert.doesNotMatch(
            html,
            /campfire-carry-landscape\.js\?v=3/
        );

        assert.match(
            sw,
            /fog-portal-v119/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=13/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=13/
        );
    }
);

test(
    'portrait Carry uses a large square viewport with controls underneath',
    () => {
        assert.match(
            portraitCss,
            /carry-flame-viewport--controller[\s\S]*aspect-ratio:\s*1\s*\/\s*1/
        );

        assert.match(
            portraitCss,
            /carry-flame-gamepad[\s\S]*position:\s*relative/
        );

        assert.match(
            portraitCss,
            /carry-flame-dpad[\s\S]*position:\s*relative/
        );

        assert.match(
            portraitCss,
            /carry-flame-action-pad[\s\S]*position:\s*relative/
        );
    }
);

test(
    'portrait Carry has no orientation lock or fullscreen request',
    () => {
        assert.doesNotMatch(
            portraitJs,
            /screen\.orientation/
        );

        assert.doesNotMatch(
            portraitJs,
            /requestFullscreen/
        );

        assert.doesNotMatch(
            portraitJs,
            /\.lock\(\s*['"]landscape['"]/
        );

        assert.match(
            portraitCss,
            /campfireChallengeImmersiveFullscreen[\s\S]*display:\s*none/
        );
    }
);

test(
    'portrait runtime removes legacy rotate gate state',
    () => {
        assert.match(
            portraitJs,
            /campfireCarryLandscapeGate/
        );

        assert.match(
            portraitJs,
            /carry-needs-landscape/
        );

        assert.match(
            portraitJs,
            /carry-landscape-active/
        );
    }
);

test(
    'legacy Mission Note source remains available while V12 owns final placement',
    () => {
        assert.match(
            portraitJs,
            /campfireCarryFlameSoulNote/
        );

        assert.match(
            portraitJs,
            /Mission note/
        );

        assert.match(
            portraitJs,
            /1 Thessalonians 5:11/
        );

        assert.match(
            portraitCss,
            /carry-flame-soul-note/
        );
    }
);

test(
    'Games landing cards use the requested compact two-column phone layout',
    () => {
        assert.match(
            portraitCss,
            /#gamesLanding[\s\S]*games-destination-card/
        );

        assert.match(
            portraitCss,
            /grid-template-columns:\s*3\.25rem\s+minmax\(0,\s*1fr\)/
        );

        assert.match(
            portraitCss,
            /"icon copy"[\s\S]*"icon action"/
        );
    }
);

test(
    'global header stays compact while Carry owns first-name identity',
    () => {
        const fsV5 =
            require('node:fs');

        const pathV5 =
            require('node:path');

        const portraitSourceV5 =
            fsV5.readFileSync(
                pathV5.join(
                    __dirname,
                    '..',
                    'public/js/campfire-carry-portrait.js'
                ),
                'utf8'
            );

        assert.match(
            portraitSourceV5,
            /headerProfileFirstName/
        );

        assert.match(
            portraitSourceV5,
            /label\.hidden\s*=\s*true/
        );

        assert.doesNotMatch(
            portraitSourceV5,
            /label\.textContent\s*=\s*firstName/
        );

        assert.match(
            portraitSourceV5,
            /campfireCarryPortraitFirstName/
        );

        assert.match(
            portraitSourceV5,
            /campfireCarryPortraitRoles/
        );
    }
);

