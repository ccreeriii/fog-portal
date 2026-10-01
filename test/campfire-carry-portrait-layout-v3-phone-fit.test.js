const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const INDEX = fs.readFileSync(
    path.join(ROOT, 'public/index.html'),
    'utf8'
);
const CSS = fs.readFileSync(
    path.join(ROOT, 'public/css/portal-portrait-polish.css'),
    'utf8'
);
const JS = fs.readFileSync(
    path.join(ROOT, 'public/js/campfire-carry-portrait.js'),
    'utf8'
);

test('real-phone follow-up publishes portrait CSS/JS v3 while keeping SW generation stable', () => {
    assert.match(
        INDEX,
        /\/css\/portal-portrait-polish\.css\?v=10/
    );
    assert.match(
        INDEX,
        /\/js\/campfire-carry-portrait\.js\?v=10/
    );
    assert.doesNotMatch(
        INDEX,
        /\/css\/portal-portrait-polish\.css\?v=2/
    );
    assert.doesNotMatch(
        INDEX,
        /\/js\/campfire-carry-portrait\.js\?v=2/
    );
});

test('host-side Carry title and reset controls receive bright contrast treatment', () => {
    assert.match(
        CSS,
        /carry-host-contrast-title/
    );
    assert.match(
        CSS,
        /carry-host-contrast-action/
    );
    assert.match(
        JS,
        /Carry portrait real-phone follow-up V3/i
    );
    assert.match(
        JS,
        /carry-host-contrast-title/
    );
    assert.match(
        JS,
        /reset team stage\|retry stage\|reset stage/i
    );
});

test('portrait controller uses height-aware phone fitting to keep game, mission, and controls visible', () => {
    assert.match(
        CSS,
        /--carry-portrait-game-size/
    );
    assert.match(
        CSS,
        /carry-portrait-screen-fit-tight/
    );
    assert.match(
        JS,
        /syncCarryPortraitScreenFitV3/
    );
    assert.match(
        JS,
        /visualViewport/
    );
    assert.match(
        JS,
        /requestCarryPortraitV3Refresh/
    );
});
