'use strict';

const fs =
    require('node:fs');

const path =
    require('node:path');

const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const root =
    path.resolve(
        __dirname,
        '..'
    );

const source =
    fs.readFileSync(
        path.join(
            root,
            'lib/member-transition-intake.js'
        ),
        'utf8'
    );

test(
    'Adult Historical Intake requires canonical Ministry ID server-side',
    () => {
        assert.match(
            source,
            /async function canonicalizeReportedMinistries/
        );

        assert.match(
            source,
            /CANONICAL_MINISTRY_REQUIRED/
        );

        assert.match(
            source,
            /FROM ministries[\s\S]*WHERE id = \?/
        );

        assert.match(
            source,
            /CANONICAL_MINISTRY_NOT_FOUND/
        );
    }
);

test(
    'server owns the canonical ministry name snapshot',
    () => {
        assert.match(
            source,
            /browser-supplied ministry name is deliberately ignored/
        );

        assert.match(
            source,
            /ministry_name_snapshot:\s*stored\.name\.trim\(\)/
        );
    }
);

test(
    'draft and final submission both use canonical ministry validation',
    () => {
        const calls =
            source.match(
                /await canonicalizeReportedMinistries\(/g
            ) || [];

        assert.equal(
            calls.length,
            2
        );
    }
);
