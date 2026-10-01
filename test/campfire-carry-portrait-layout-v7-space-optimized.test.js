const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

function read(file) {
    return fs.readFileSync(
        path.join(ROOT, file),
        'utf8'
    );
}

const html = read('public/index.html');
const css = read(
    'public/css/portal-portrait-polish.css'
);
const portrait = read(
    'public/js/campfire-carry-portrait.js'
);
const sw = read('public/sw.js');

test(
    'V7 portrait publication is coherent',
    () => {
        assert.ok(
            html.includes(
                '/css/portal-portrait-polish.css?v=8'
            )
        );

        assert.ok(
            html.includes(
                '/js/campfire-carry-portrait.js?v=8'
            )
        );

        assert.ok(
            sw.includes(
                '/css/portal-portrait-polish.css?v=8'
            )
        );

        assert.ok(
            sw.includes(
                '/js/campfire-carry-portrait.js?v=8'
            )
        );

        assert.ok(
            sw.includes(
                "const CACHE_NAME = 'fog-portal-v119';"
            )
        );
    }
);

test(
    'V7 expands square geometry from the actual mount',
    () => {
        assert.ok(
            portrait.includes(
                'const mountWidth ='
            )
        );

        assert.ok(
            portrait.includes(
                'mount.getBoundingClientRect()'
            )
        );

        assert.ok(
            portrait.includes(
                'mountWidth - 8'
            )
        );

        assert.ok(
            portrait.includes(
                'screenWidth - 16'
            )
        );

        assert.ok(
            portrait.includes(
                '372'
            )
        );
    }
);

test(
    'V7 compact mission meta mirrors stage and timer beside Help',
    () => {
        assert.ok(
            portrait.includes(
                'CARRY PORTRAIT V7 — COMPACT MISSION META'
            )
        );

        assert.ok(
            portrait.includes(
                'campfireCarryPortraitStageTitle'
            )
        );

        assert.ok(
            portrait.includes(
                'campfireCarryPortraitStageTimer'
            )
        );

        assert.ok(
            portrait.includes(
                "header.insertBefore("
            )
        );

        assert.ok(
            css.includes(
                '#campfireCarryFlameControllerStatus'
            )
        );

        assert.ok(
            css.includes(
                '#campfireCarryPortraitMissionMeta'
            )
        );
    }
);

test(
    'V7 reduces joystick footprint',
    () => {
        assert.ok(
            css.includes(
                'width:\n            6.4rem !important;'
            )
        );

        assert.ok(
            css.includes(
                'height:\n            6.4rem !important;'
            )
        );

        assert.ok(
            css.includes(
                '2.7rem !important'
            )
        );
    }
);

test(
    'V7 retains Mission Note and three-column controls',
    () => {
        assert.ok(
            css.includes(
                '.carry-flame-soul-note'
            )
        );

        assert.ok(
            css.includes(
                '.carry-flame-gamepad'
            )
        );

        assert.ok(
            css.includes(
                '0.86fr'
            )
        );

        assert.ok(
            css.includes(
                '0.78fr'
            )
        );

        assert.ok(
            css.includes(
                '0.94fr'
            )
        );
    }
);
