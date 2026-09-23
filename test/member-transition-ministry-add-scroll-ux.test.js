'use strict';

const fs =
    require('node:fs');

const path =
    require('node:path');

const test =
    require('node:test');

const assert =
    require('node:assert/strict');

const source =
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

test(
    'Add Ministry remembers the new row index before rerendering',
    () => {
        const marker =
            "'+ Add ministry from FOG list'";

        const start =
            source.indexOf(
                marker
            );

        assert.ok(
            start >= 0
        );

        const region =
            source.slice(
                start,
                start + 5000
            );

        assert.match(
            region,
            /const addedIndex\s*=\s*state\.model[\s\S]*?\.reported_ministries[\s\S]*?\.length/
        );

        assert.match(
            region,
            /\.push\(\s*newMinistryRow\(\)\s*\)/
        );

        assert.match(
            region,
            /renderStep\(\);[\s\S]*?focusAddedMinistry\(\s*addedIndex\s*\)/
        );
    }
);

test(
    'new Ministry card is scroll-targetable after Step 4 rerender',
    () => {
        const start =
            source.indexOf(
                'function ministryRow'
            );

        const end =
            source.indexOf(
                'function renderMinistryHistory',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const region =
            source.slice(
                start,
                end
            );

        assert.match(
            region,
            /memberIntakeMinistryIndex/
        );

        assert.match(
            region,
            /String\(index\)/
        );
    }
);

test(
    'new Ministry UX scrolls to the added card and focuses its canonical selector',
    () => {
        const start =
            source.indexOf(
                'function focusAddedMinistry'
            );

        const end =
            source.indexOf(
                'function ministryRow',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start
        );

        const region =
            source.slice(
                start,
                end
            );

        assert.match(
            region,
            /scrollIntoView/
        );

        assert.match(
            region,
            /behavior:\s*'smooth'/
        );

        assert.match(
            region,
            /block:\s*'center'/
        );

        assert.match(
            region,
            /select\[aria-label="Ministry"\]/
        );

        assert.match(
            region,
            /!select\.disabled/
        );

        assert.match(
            region,
            /select\.focus/
        );
    }
);

test(
    'Ministry auto-scroll UX publishes under a fresh PWA revision',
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
            /member-transition-intake\.js\?v=7/
        );

        assert.match(
            sw,
            /fog-portal-v68/
        );

        assert.match(
            sw,
            /member-transition-intake\.js\?v=7/
        );
    }
);
