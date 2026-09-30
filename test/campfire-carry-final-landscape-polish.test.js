'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

function read(rel) {
    return fs.readFileSync(
        path.join(
            ROOT,
            rel
        ),
        'utf8'
    );
}

const server =
    read('server.js');

const index =
    read('public/index.html');

const sw =
    read('public/sw.js');

const carry =
    read(
        'public/js/campfire-carry-flame.js'
    );

const landscape =
    read(
        'public/js/campfire-carry-landscape.js'
    );

const landscapeCss =
    read(
        'public/css/campfire-carry-landscape.css'
    );

const physics =
    read(
        'lib/campfire-missions/carry-the-flame-physics.js'
    );

test(
    'Carry installation video uses Strong Admin runtime media',
    () => {
        assert.match(
            server,
            /carry_install_guide_video/
        );

        assert.match(
            server,
            /\/api\/settings\/carry-install-guide/
        );

        assert.match(
            server,
            /requireStrongAdmin/
        );

        assert.match(
            server,
            /runtime-data[\s\S]*carry-media/
        );

        assert.match(
            server,
            /express\.raw/
        );

        assert.match(
            server,
            /video\/mp4/
        );
    }
);

test(
    'Super Admin profile exposes dedicated Carry MP4 upload',
    () => {
        assert.match(
            index,
            /id="carryInstallGuideInput"/
        );

        assert.match(
            index,
            /accept="video\/mp4"/
        );

        assert.match(
            index,
            /handleCarryInstallGuideUpload/
        );

        assert.match(
            index,
            /\/api\/settings\/carry-install-guide/
        );
    }
);

test(
    'portrait Rotate screen loads optional installation video',
    () => {
        assert.match(
            landscape,
            /campfireCarryInstallGuideVideo/
        );

        assert.match(
            landscape,
            /loadCarryInstallGuide/
        );

        assert.match(
            landscape,
            /\/api\/settings\/carry-install-guide/
        );

        assert.match(
            landscape,
            /install FOG Portal first/
        );
    }
);

test(
    'role help is optimized as a two-column landscape grid',
    () => {
        assert.match(
            landscapeCss,
            /#campfireCarryFlameRoleHelpBody/
        );

        assert.match(
            landscapeCss,
            /repeat\(\s*2,\s*minmax\(0,\s*1fr\)\s*\)/
        );

        assert.match(
            landscapeCss,
            /carry-flame-role-help-button/
        );
    }
);

test(
    'landscape viewport fills controller and side controls are vertically centered',
    () => {
        assert.match(
            landscapeCss,
            /\.carry-flame-viewport--controller[\s\S]*position:\s*absolute/
        );

        assert.match(
            landscapeCss,
            /\.carry-flame-dpad[\s\S]*top:\s*52%/
        );

        assert.match(
            landscapeCss,
            /\.carry-flame-action-pad[\s\S]*top:\s*52%/
        );
    }
);

test(
    'controller camera expands to the actual landscape aspect ratio',
    () => {
        assert.match(
            carry,
            /aspectMatchedControllerWidth/
        );

        assert.match(
            carry,
            /Math\.max\([\s\S]*CONTROLLER_WORLD_VIEW_WIDTH/
        );

        assert.match(
            carry,
            /usedWorldWidth/
        );
    }
);

test(
    'own Campfire receives first-person completion copy without changing authority',
    () => {
        assert.match(
            carry,
            /YOUR CAMPFIRE HAS LIT ITS FLAME!/
        );

        assert.match(
            physics,
            /HAS LIT THEIR FLAME! Their path is now open to help others\./
        );
    }
);

test(
    'Participants and Chat receive landscape-specific compact layouts',
    () => {
        assert.match(
            landscapeCss,
            /data-campfire-immersive-panel="participants"/
        );

        assert.match(
            landscapeCss,
            /campfire-challenge-roster-member/
        );

        assert.match(
            landscapeCss,
            /data-campfire-immersive-panel="chat"/
        );

        assert.match(
            landscapeCss,
            /campfire-challenge-chat-message-actions/
        );

        assert.match(
            landscapeCss,
            /campfire-challenge-reaction-area/
        );

        assert.match(
            landscapeCss,
            /#campfireChallengeChatDisclosureButton/
        );

        assert.match(
            landscapeCss,
            /carry-role-help-open/
        );

        assert.match(
            carry,
            /carry-role-help-open/
        );
    }
);

test(
    'authoritative Keeper and jump contracts use enlarged proportional tuning',
    () => {
        assert.match(
            physics,
            /PLAYER_WIDTH\s*=\s*96/
        );

        assert.match(
            physics,
            /PLAYER_HEIGHT\s*=\s*96/
        );

        assert.match(
            physics,
            /JUMP_IMPULSE\s*=\s*960/
        );

        assert.match(
            carry,
            /PREDICTED_JUMP_IMPULSE\s*=\s*960/
        );
    }
);

test(
    'final landscape publication is coherent',
    () => {
        assert.match(
            index,
            /campfire-carry-flame\.js\?v=14/
        );

        assert.match(
            index,
            /campfire-carry-landscape\.css\?v=4/
        );

        assert.match(
            index,
            /campfire-carry-landscape\.js\?v=3/
        );

        assert.match(
            sw,
            /fog-portal-v118/
        );

        assert.match(
            sw,
            /campfire-carry-flame\.js\?v=14/
        );

        assert.match(
            sw,
            /campfire-carry-landscape\.css\?v=4/
        );

        assert.match(
            sw,
            /campfire-carry-landscape\.js\?v=3/
        );
    }
);
