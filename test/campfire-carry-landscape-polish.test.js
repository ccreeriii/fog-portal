'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const index = fs.readFileSync(
    path.join(ROOT, 'public/index.html'),
    'utf8'
);

const sw = fs.readFileSync(
    path.join(ROOT, 'public/sw.js'),
    'utf8'
);

const client = fs.readFileSync(
    path.join(
        ROOT,
        'public/js/campfire-carry-landscape.js'
    ),
    'utf8'
);

const css = fs.readFileSync(
    path.join(
        ROOT,
        'public/css/campfire-carry-landscape.css'
    ),
    'utf8'
);

test(
    'Carry publishes isolated landscape assets and SW v117',
    () => {
        assert.match(
            index,
            /campfire-carry-landscape\.css\?v=3/
        );

        assert.match(
            index,
            /campfire-carry-landscape\.js\?v=3/
        );

        assert.match(
            sw,
            /fog-portal-v117/
        );
    }
);

test(
    'portrait phone receives a rotate-to-landscape gate',
    () => {
        assert.match(
            client,
            /Rotate your phone/
        );

        assert.match(
            client,
            /orientation: portrait/
        );

        assert.match(
            client,
            /isPhoneSized/
        );

        assert.match(
            client,
            /isActuallyVisible/
        );

        assert.match(
            client,
            /deactivateLandscapeExperience/
        );

        assert.match(
            client,
            /popstate/
        );

        assert.match(
            client,
            /hashchange/
        );

        assert.match(
            css,
            /\.carry-landscape-gate/
        );

        assert.match(
            css,
            /html:not\(\.carry-needs-landscape\)/
        );
    }
);

test(
    'orientation lock is best-effort rather than required',
    () => {
        assert.match(
            client,
            /screen\.orientation/
        );

        assert.match(
            client,
            /\.lock\('landscape'\)/
        );

        assert.match(
            client,
            /manual rotation/
        );
    }
);

test(
    'mobile landscape uses dynamic viewport and safe areas',
    () => {
        assert.match(
            css,
            /orientation: landscape/
        );

        assert.match(
            css,
            /safe-area-inset-bottom/
        );

        assert.match(
            css,
            /carry-landscape-active/
        );

        assert.match(
            css,
            /position: fixed/
        );
    }
);

test(
    'gamepad becomes an overlay instead of a vertical row',
    () => {
        assert.match(
            css,
            /\.carry-flame-gamepad/
        );

        assert.match(
            css,
            /pointer-events: none/
        );

        assert.match(
            css,
            /\.carry-flame-gamepad > \*/
        );
    }
);

test(
    'quick signals are hidden for stages 1 through 5',
    () => {
        assert.match(
            client,
            /Number\(number\) >= 6/
        );

        assert.match(
            css,
            /\.carry-signals-hidden/
        );

        assert.match(
            css,
            /display: none !important/
        );
    }
);

test(
    'cooperative stages retain readable quick signals',
    () => {
        assert.match(
            client,
            /carry-signals-enabled/
        );

        assert.match(
            client,
            /Quick cooperation signals/
        );

        assert.match(
            css,
            /\.carry-signals-enabled/
        );
    }
);
