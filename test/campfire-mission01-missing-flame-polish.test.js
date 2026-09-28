'use strict';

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

const test =
    require(
        'node:test'
    );

const ROOT =
    path.resolve(
        __dirname,
        '..'
    );

function read(relativePath) {
    return fs.readFileSync(
        path.join(
            ROOT,
            relativePath
        ),
        'utf8'
    );
}

const backend =
    read(
        'lib/campfire-missions/i-am-a-child-of-god-missing-flame-live.js'
    );

const live =
    read(
        'public/js/campfire-challenge-live.js'
    );

const css =
    read(
        'public/css/campfire-challenge-live.css'
    );

const html =
    read(
        'public/index.html'
    );

const sw =
    read(
        'public/sw.js'
    );


test(
    'Missing Flame has a 30-second authoritative answer deadline',
    () => {
        assert.match(
            backend,
            /MISSING_FLAME_ANSWER_WINDOW_MS\s*=\s*30\s*\*\s*1000/
        );

        assert.match(
            backend,
            /answer_timing/
        );

        assert.match(
            backend,
            /deadline_at_ms/
        );

        assert.match(
            backend,
            /MISSING_FLAME_ANSWER_WINDOW_EXPIRED/
        );
    }
);


test(
    'first accepted responder identity is public while answer content remains reveal-only',
    () => {
        assert.match(
            backend,
            /publicTeam\.responder_youth_id/
        );

        const responder =
            backend.indexOf(
                'publicTeam.responder_youth_id'
            );

        const correct =
            backend.indexOf(
                'publicTeam.correct',
                responder
            );

        const choice =
            backend.indexOf(
                'publicTeam.choice_index',
                responder
            );

        assert.ok(
            responder >=
                0
        );

        assert.ok(
            correct >
                responder
        );

        assert.ok(
            choice >
                responder
        );
    }
);


test(
    'projector shows locked responder then selected answer with green or red result after reveal',
    () => {
        assert.match(
            live,
            /OFFICIAL RESPONDER/
        );

        assert.match(
            live,
            /Hidden until reveal/
        );

        assert.match(
            live,
            /✓ CORRECT/
        );

        assert.match(
            live,
            /✕ WRONG/
        );

        assert.match(
            live,
            /NO ANSWER · 0 POINTS/
        );
    }
);


test(
    'projector and lobby titles are explicitly readable on dark surfaces',
    () => {
        assert.match(
            css,
            /\.campfire-projector-team-header h3[\s\S]*?color:\s*#FFFFFF/
        );

        assert.match(
            css,
            /#campfireChallengeLiveTitle[\s\S]*?color:\s*#FFFFFF/
        );
    }
);


test(
    'final Question 10 reveal waits five seconds then presents authoritative winner or tie',
    () => {
        assert.match(
            live,
            /MISSING_FLAME_WINNER_DELAY_MS\s*=\s*5\s*\*\s*1000/
        );

        assert.match(
            live,
            /mission\.final_question/
        );

        assert.match(
            live,
            /mission\.revealed_at_ms/
        );

        assert.match(
            live,
            /team\.score/
        );

        assert.match(
            live,
            /MISSING FLAME WINNER/
        );

        assert.match(
            live,
            /JOINT MISSING FLAME WINNERS/
        );

        assert.match(
            live,
            /IT’S A TIE!/
        );

        assert.match(
            css,
            /campfireMissionWinnerEnter/
        );
    }
);


test(
    '4B2C uses current live asset and service-worker revisions',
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
            sw,
            /fog-portal-v108/
        );
    }
);
