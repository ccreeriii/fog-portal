'use strict';

const fs =
    require('node:fs');

const path =
    require('node:path');

const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const intakeSource =
    fs.readFileSync(
        path.join(
            __dirname,
            '..',
            'public',
            'js',
            'member-transition-intake.js'
        ),
        'utf8'
    );

const httpSource =
    fs.readFileSync(
        path.join(
            __dirname,
            '..',
            'lib',
            'member-transition-http.js'
        ),
        'utf8'
    );

test(
    'canonical Ministry replacement works with an input that relies on the HTML default text type',
    () => {
        const helperStart =
            intakeSource.indexOf(
                'function installCanonicalMinistrySelect'
            );

        const helperEnd =
            intakeSource.indexOf(
                'function ',
                helperStart + 20
            );

        assert.ok(
            helperStart >= 0
        );

        const helper =
            intakeSource.slice(
                helperStart,
                helperEnd > helperStart
                    ? helperEnd
                    : helperStart + 10000
            );

        /*
         * The Ministry renderer creates an input without setting
         * an explicit type="text" attribute. In a real browser its
         * property defaults to text, but CSS selector
         * input[type="text"] does not match that missing attribute.
         *
         * The helper must therefore inspect input elements and then
         * use the existing exact placeholder discriminator.
         */
        assert.match(
            helper,
            /querySelectorAll\(\s*'input'\s*\)/
        );

        assert.doesNotMatch(
            helper,
            /input\[type=["']text["']\]/
        );

        assert.match(
            helper,
            /placeholder[\s\S]*ministry name/i
        );

        assert.match(
            helper,
            /replaceWith\([\s\S]*select/
        );
    }
);

test(
    'Ministry History still creates the canonical-replacement target with the expected placeholder',
    () => {
        const start =
            intakeSource.indexOf(
                'function ministryRow'
            );

        const end =
            intakeSource.indexOf(
                'function renderMinistryHistory',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const region =
            intakeSource.slice(
                start,
                end
            );

        assert.match(
            region,
            /el\(\s*'input'/
        );

        assert.match(
            region,
            /name\.placeholder\s*=\s*'Ministry name'/
        );

        assert.match(
            region,
            /installCanonicalMinistrySelect\(\s*card,\s*row\s*\)/
        );
    }
);

test(
    'canonical Ministry validation failures are normal client validation errors instead of generic 500s',
    () => {
        const start =
            httpSource.indexOf(
                'const adultIntakeErrorStatus'
            );

        const end =
            httpSource.indexOf(
                'const sendAdultIntakeError',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const region =
            httpSource.slice(
                start,
                end
            );

        assert.match(
            region,
            /CANONICAL_MINISTRY_REQUIRED/
        );

        assert.match(
            region,
            /CANONICAL_MINISTRY_NOT_FOUND/
        );

        assert.match(
            region,
            /return 400/
        );
    }
);

test(
    'fixed Adult Intake publishes under a fresh cache revision',
    () => {
        const index =
            fs.readFileSync(
                path.join(
                    __dirname,
                    '..',
                    'public',
                    'index.html'
                ),
                'utf8'
            );

        const sw =
            fs.readFileSync(
                path.join(
                    __dirname,
                    '..',
                    'public',
                    'sw.js'
                ),
                'utf8'
            );

        assert.match(
            index,
            /member-transition-intake\.js\?v=6/
        );

        assert.match(
            sw,
            /fog-portal-v67/
        );

        assert.match(
            sw,
            /member-transition-intake\.js\?v=6/
        );
    }
);
