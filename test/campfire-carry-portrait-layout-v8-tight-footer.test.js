import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const css = fs.readFileSync(path.join(root, 'public/css/portal-portrait-polish.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

test('V8 portrait publication is coherent', () => {
    assert.match(index, /portal-portrait-polish\.css\?v=15/);
    assert.match(index, /campfire-carry-portrait\.js\?v=16/);
    assert.match(sw, /portal-portrait-polish\.css\?v=15/);
    assert.match(sw, /campfire-carry-portrait\.js\?v=16/);
    assert.match(sw, /fog-portal-v119/);
});

test('V8 reduces side gutters across the main portrait surfaces', () => {
    assert.match(css, /CARRY PORTRAIT V8 — TIGHTER FOOTER \+ MINIMAL SIDE GUTTERS/);
    assert.match(css, /width:\s*calc\(100%\s*-\s*0\.12rem\)\s*!important/);
    assert.match(css, /width:\s*calc\(100%\s*-\s*0\.06rem\)\s*!important/);
});

test('V8 keeps the bottom member card in normal flow directly after the controls', () => {
    assert.match(css, /#campfireChallengeMemberControls\s*\{[\s\S]*position:\s*static\s*!important/);
    assert.match(css, /#campfireChallengeMemberControls\s*\{[\s\S]*margin:\s*0\s+auto\s+0\.02rem\s*!important/);
    assert.match(css, /#campfireChallengeMemberControls\s*\{[\s\S]*transform:\s*none\s*!important/);
});

test('V8 further reduces the joystick footprint for the tighter screenshot-2 layout', () => {
    assert.match(css, /carry-flame-dpad\s*\{[\s\S]*transform:\s*scale\(0\.88\)\s*!important/);
    assert.match(css, /carry-flame-dpad\s*\{[\s\S]*transform:\s*scale\(0\.84\)\s*!important/);
});
