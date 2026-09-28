'use strict';

const test =
    require(
        'node:test'
    );

const assert =
    require(
        'node:assert/strict'
    );

const fs =
    require(
        'node:fs'
    );

const path =
    require(
        'node:path'
    );

const root =
    path.resolve(
        __dirname,
        '..'
    );

const html =
    fs.readFileSync(
        path.join(
            root,
            'public',
            'index.html'
        ),
        'utf8'
    );

const source =
    fs.readFileSync(
        path.join(
            root,
            'public',
            'js',
            'campfire-challenge-live.js'
        ),
        'utf8'
    );

const css =
    fs.readFileSync(
        path.join(
            root,
            'public',
            'css',
            'campfire-challenge-live.css'
        ),
        'utf8'
    );

test(
    'Projector live UI uses a high-contrast presentation banner',
    () => {
        assert.match(
            html,
            /campfire-challenge-live\.css\?v=8/
        );

        assert.match(
            html,
            /campfire-challenge-live\.js\?v=12/
        );

        assert.match(
            css,
            /Phase 3D — Projector visual polish/
        );

        assert.match(
            css,
            /\.campfire-projector-header\s*\{[\s\S]*?#4A1708/
        );

        assert.match(
            css,
            /\.campfire-projector-header \*[\s\S]*?color:\s*#FFF7ED/
        );
    }
);

test(
    'Projector landscape keeps the timer horizontal above a dynamic team grid',
    () => {
        assert.match(
            css,
            /\.campfire-projector-stage\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/
        );

        assert.match(
            css,
            /\.campfire-projector-clock-panel\s*\{[\s\S]*?width:\s*100%/
        );

        for (
            const count
            of
            [
                2,
                3,
                4,
                5
            ]
        ) {
            assert.match(
                css,
                new RegExp(
                    `data-team-count="${count}"`
                )
            );
        }
    }
);

test(
    'Projector team cards render authoritative controller names without creating another roster',
    () => {
        assert.match(
            source,
            /function projectorControllersForTeam/
        );

        assert.match(
            source,
            /currentControllers\(\)/
        );

        assert.match(
            source,
            /controller\.campfire_id/
        );

        assert.match(
            source,
            /controllerName\(\s*controller\s*\)/
        );

        assert.match(
            source,
            /campfire-projector-team-roster/
        );

        assert.match(
            source,
            /rosterTitle\.textContent\s*=\s*'Controllers'/
        );

        assert.doesNotMatch(
            source,
            /projector.*create.*membership/i
        );
    }
);

test(
    'Projector team count drives two-to-five Campfire presentation',
    () => {
        assert.match(
            source,
            /container\.dataset\.teamCount/
        );

        assert.match(
            source,
            /String\(\s*teams\.length\s*\)/
        );

        assert.match(
            source,
            /campfire-projector-team-score-block/
        );
    }
);
