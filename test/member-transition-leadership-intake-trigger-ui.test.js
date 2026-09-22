'use strict';

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');

const index = fs.readFileSync(
    path.join(root, 'public/index.html'),
    'utf8'
);

const ui = fs.readFileSync(
    path.join(
        root,
        'public/js/member-transition-leadership.js'
    ),
    'utf8'
);

const css = fs.readFileSync(
    path.join(
        root,
        'public/css/member-transition-leadership.css'
    ),
    'utf8'
);

const sw = fs.readFileSync(
    path.join(root, 'public/sw.js'),
    'utf8'
);

test(
    'Member Journey Review exposes an explicit Adult Historical Intake trigger',
    () => {
        assert.match(
            index,
            /memberJourneyOpenAdultIntakeButton/
        );

        assert.match(
            index,
            /Open Adult Historical Intake/
        );

        assert.match(
            index,
            /memberJourneyAdultIntakeSearch/
        );
    }
);

test(
    'Adult Intake trigger searches existing Directory members and uses protected leadership endpoint',
    () => {
        assert.match(
            ui,
            /requestJson\(\s*'\/api\/youth'/
        );

        assert.match(
            ui,
            /\/members\/\$\{youthId\}\/adult-intake/
        );

        assert.match(
            ui,
            /hasReviewPermission\(\)/
        );

        assert.match(
            ui,
            /window\.confirm/
        );
    }
);

test(
    'Adult Intake trigger fails closed for an existing accelerated transition',
    () => {
        assert.match(
            ui,
            /accelerated_confirmation/
        );

        assert.match(
            ui,
            /Adult Historical Intake was not opened/
        );
    }
);

test(
    'Adult Intake leadership assets publish under fresh revisions',
    () => {
        assert.match(
            index,
            /member-transition-leadership\.css\?v=2/
        );

        assert.match(
            index,
            /member-transition-leadership\.js\?v=2/
        );

        assert.match(
            sw,
            /fog-portal-v66/
        );

        assert.match(
            sw,
            /member-transition-leadership\.js\?v=2/
        );

        assert.match(
            sw,
            /member-transition-leadership\.css\?v=2/
        );

        assert.match(
            css,
            /member-journey-intake-creator/
        );
    }
);
