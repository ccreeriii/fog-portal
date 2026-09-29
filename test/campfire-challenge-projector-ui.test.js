'use strict';

const assert =
    require('node:assert/strict');

const fs =
    require('node:fs');

const path =
    require('node:path');

const {
    test
} =
    require('node:test');

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

const html =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'index.html'
        ),
        'utf8'
    );

const live =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'js',
            'campfire-challenge-live.js'
        ),
        'utf8'
    );

const css =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'css',
            'campfire-challenge-live.css'
        ),
        'utf8'
    );

const sw =
    fs.readFileSync(
        path.join(
            ROOT,
            'public',
            'sw.js'
        ),
        'utf8'
    );

function projectorSource() {
    const startMarker =
        'CAMPFIRE CHALLENGE PROJECTOR DISPLAY START';

    const endMarker =
        'CAMPFIRE CHALLENGE PROJECTOR DISPLAY END';

    const start =
        live.indexOf(
            startMarker
        );

    const end =
        live.indexOf(
            endMarker,
            start
        );

    assert.ok(
        start >= 0
    );

    assert.ok(
        end > start
    );

    return live.slice(
        start,
        end
    );
}

test(
    'Projector surface is integrated and live assets use current published revisions',
    () => {
        for (
            const id
            of [
                'campfireChallengeOpenProjector',
                'campfireChallengeProjector',
                'campfireChallengeProjectorTitle',
                'campfireChallengeProjectorRound',
                'campfireChallengeProjectorGame',
                'campfireChallengeProjectorStatus',
                'campfireChallengeProjectorTimer',
                'campfireChallengeProjectorTeams',
                'campfireChallengeProjectorFullscreen',
                'campfireChallengeProjectorClose'
            ]
        ) {
            assert.match(
                html,
                new RegExp(
                    `id="${id}"`
                )
            );
        }

        assert.match(
            html,
            /\/css\/campfire-challenge-live\.css\?v=8/
        );

        assert.match(
            html,
            /\/js\/campfire-challenge-live\.js\?v=13/
        );

        assert.doesNotMatch(
            html,
            /campfire-challenge-live\.(css|js)\?v=1(?:["'])/
        );
    }
);

test(
    'Projector consumes authoritative Challenge snapshot fields',
    () => {
        const source =
            projectorSource();

        assert.match(
            source,
            /state\.snapshot\.challenge/
        );

        assert.match(
            source,
            /state\.snapshot\.teams/
        );

        assert.match(
            source,
            /state\.snapshot\.controller_limits/
        );

        assert.match(
            source,
            /round\.round_number/
        );

        assert.match(
            source,
            /round\.game_key/
        );

        assert.match(
            source,
            /round\.status/
        );

        assert.match(
            source,
            /team\.score/
        );

        assert.match(
            source,
            /team\.controller_count/
        );

        assert.match(
            live,
            /round\.remaining_ms/
        );

        assert.match(
            live,
            /displayedRemainingMs\(\)/
        );
    }
);

test(
    'Projector implementation contains no mutating Challenge transport',
    () => {
        const source =
            projectorSource();

        assert.doesNotMatch(
            source,
            /emitAck\s*\(/
        );

        assert.doesNotMatch(
            source,
            /challenge:round:/
        );

        assert.doesNotMatch(
            source,
            /challenge:controller:/
        );

        assert.doesNotMatch(
            source,
            /challenge:score/
        );

        assert.match(
            html,
            /Display only · No game controls/
        );
    }
);

test(
    'Projector shows Campfire readiness counts with authoritative controller identity',
    () => {
        const source =
            projectorSource();

        assert.match(
            source,
            /controller_count/
        );

        assert.match(
            source,
            /controller_limits/
        );

        assert.match(
            source,
            /controllers assigned · Minimum met/
        );

        assert.doesNotMatch(
            source,
            /controllers · Ready/
        );

        assert.match(
            source,
            /controllerName\s*\(/
        );

        assert.doesNotMatch(
            source,
            /profile_picture/
        );
    }
);

test(
    'Projector fullscreen uses the standard browser Fullscreen API',
    () => {
        const source =
            projectorSource();

        assert.match(
            source,
            /requestFullscreen/
        );

        assert.match(
            source,
            /exitFullscreen/
        );

        assert.match(
            source,
            /fullscreenElement/
        );

        assert.doesNotMatch(
            source,
            /webkitRequestFullscreen|mozRequestFullScreen|msRequestFullscreen/
        );
    }
);

test(
    'Projector grid remains dynamic for two-to-five participating Campfires',
    () => {
        assert.match(
            css,
            /\.campfire-projector-teams/
        );

        assert.match(
            css,
            /repeat\(\s*auto-fit/
        );

        assert.match(
            css,
            /minmax/
        );

        assert.doesNotMatch(
            css,
            /\.campfire-projector-teams[^}]*grid-template-columns:\s*repeat\(5,/s
        );
    }
);

test(
    'Projector remains isolated from Life Points and canonical Campfire membership',
    () => {
        const source =
            projectorSource();

        assert.doesNotMatch(
            source,
            /point_transactions|game_score_logs|gamification_points|lifePointsAwarded/i
        );

        assert.doesNotMatch(
            source,
            /small_group_members|\/api\/small-groups/i
        );

        const start =
            html.indexOf(
                'id="campfireChallengeProjector"'
            );

        const end =
            html.indexOf(
                'id="campfireChallengeJoinPanel"',
                start
            );

        assert.ok(
            start >= 0
        );

        assert.ok(
            end > start
        );

        const markup =
            html.slice(
                start,
                end
            );

        assert.doesNotMatch(
            markup,
            /Life Points|Life Point/i
        );
    }
);

test(
    'Projector preserves accepted Phase 2 shell assets with Phase 3E service-worker generation',
    () => {
        assert.match(
            html,
            /campfire-challenge\.css\?v=5/
        );

        assert.match(
            html,
            /campfire-challenge\.js\?v=6/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v113';/
        );
    }
);
