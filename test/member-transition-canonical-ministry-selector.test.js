'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');

const ui = fs.readFileSync(
    path.join(
        root,
        'public/js/member-transition-intake.js'
    ),
    'utf8'
);

const index = fs.readFileSync(
    path.join(
        root,
        'public/index.html'
    ),
    'utf8'
);

const sw = fs.readFileSync(
    path.join(
        root,
        'public/sw.js'
    ),
    'utf8'
);

test(
    'Adult Historical Intake loads ministries from the canonical Portal list',
    () => {
        assert.match(
            ui,
            /const CANONICAL_MINISTRIES_API\s*=\s*[\s\S]*'\/api\/ministries'/
        );

        assert.match(
            ui,
            /loadCanonicalMinistries/
        );

        assert.match(
            ui,
            /requestJson\(\s*CANONICAL_MINISTRIES_API/
        );
    }
);

test(
    'Ministry History replaces the free-text ministry control with a select',
    () => {
        assert.match(
            ui,
            /installCanonicalMinistrySelect/
        );

        assert.match(
            ui,
            /document\.createElement\(\s*'select'\s*\)/
        );

        assert.match(
            ui,
            /freeTextInput\.replaceWith\(\s*select\s*\)/
        );

        assert.match(
            ui,
            /row\.ministry_id\s*=\s*ministry\.id/
        );

        assert.match(
            ui,
            /row[\s\S]*ministry_name_snapshot\s*=\s*ministry\.name/
        );
    }
);

test(
    'legacy free-text rows cannot pass final validation without a canonical ministry id',
    () => {
        assert.match(
            ui,
            /Please select a ministry from the FOG ministry list for every service-history entry\./
        );

        assert.match(
            ui,
            /Number\(\s*row\.ministry_id\s*\)/
        );

        assert.match(
            ui,
            /No fuzzy guessing is allowed/
        );
    }
);

test(
    'new ministry selector publishes through a fresh PWA revision',
    () => {
        assert.match(
            index,
            /member-transition-intake\.js\?v=8/
        );

        assert.match(
            sw,
            /fog-portal-v99/
        );

        assert.match(
            sw,
            /member-transition-intake\.js\?v=8/
        );
    }
);
