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
    'final validation checks canonical Ministry IDs from the defined rows collection',
    () => {
        const start =
            source.indexOf(
                'function validateFinal()'
            );

        const end =
            source.indexOf(
                'async function saveDraft()',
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
            /const rows\s*=\s*state\.model[\s\S]*?\.reported_ministries/
        );

        assert.match(
            region,
            /rows\.some\([\s\S]*?row\.ministry_id/
        );

        assert.doesNotMatch(
            region,
            /\bministries\.some\(/
        );
    }
);

test(
    'final submission cannot become a silent dead button if client validation throws',
    () => {
        const start =
            source.indexOf(
                'async function submitFinal()'
            );

        const end =
            source.indexOf(
                'function closeModal()',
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
            /try\s*\{[\s\S]*?validation\s*=\s*validateFinal\(\)/
        );

        assert.match(
            region,
            /catch\s*\([^)]*\)\s*\{[\s\S]*?setStatus\(/
        );

        assert.match(
            region,
            /could not validate your final review/i
        );

        assert.match(
            region,
            /requestJson\(\s*SUBMIT_URL/
        );
    }
);

test(
    'final submit fix publishes under fresh Adult Intake and PWA revisions',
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
            /member-transition-intake\.js\?v=8/
        );

        assert.match(
            sw,
            /fog-portal-v69/
        );

        assert.match(
            sw,
            /member-transition-intake\.js\?v=8/
        );
    }
);
