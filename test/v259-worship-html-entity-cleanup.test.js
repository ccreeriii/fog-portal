'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const importer = require(path.join(ROOT, 'lib', 'worship-chord-importer'));

test('v259 (1): cleanWorshipText decodes apostrophes, quotes, colons, dashes, ellipses, spaces & double-encoded entities', () => {
    assert.equal(typeof importer.cleanWorshipText, 'function');
    assert.equal(importer.cleanWorshipText('I&rsquo;m clean'), "I'm clean");
    assert.equal(importer.cleanWorshipText('I&amp;rsquo;m washed &amp; redeemed'), "I'm washed & redeemed");
    assert.equal(
        importer.cleanWorshipText('&ldquo;Holy&rdquo; &lsquo;Lord&rsquo; &#8217;tis &#x27;grace&#x27;'),
        '"Holy" \'Lord\' \'tis \'grace\''
    );
    assert.equal(importer.cleanWorshipText('Verse&colon; 1&semi; Praise&excl; Who&quest;'), 'Verse: 1; Praise! Who?');
    assert.equal(importer.cleanWorshipText('Alpha&ndash;Omega &mdash; forever&hellip;&nbsp;Amen'), 'Alpha-Omega - forever... Amen');
    assert.equal(importer.cleanWorshipText('[F\u266Fm] [B\u266D] [B&sol;D&num;]'), '[F#m] [Bb] [B/D#]');
    assert.equal(importer.cleanWorshipText('Zero\u200BWidth\uFEFFClean'), 'ZeroWidthClean');
});

test('v259 (2): convertTextToChordPro decodes entities while preserving chord alignment & line structure', () => {
    const sample = [
        '[Verse 1]',
        '      B/D#   E',
        'I&rsquo;m clean',
        'F#   G#m        B/D#  E',
        'You&apos;ve &ldquo;saved&rdquo; me&hellip;'
    ].join('\n');

    const res = importer.convertTextToChordPro(sample);
    assert.ok(res.chordpro.includes("I'm clean") || res.chordpro.includes("I'm"), 'Apostrophe must decode to plain single quote');
    assert.ok(!res.chordpro.includes('&rsquo;'), 'Raw &rsquo; must never remain');
    assert.ok(!res.chordpro.includes('&apos;'), 'Raw &apos; must never remain');
    assert.ok(!res.chordpro.includes('&ldquo;'), 'Raw &ldquo; must never remain');
    assert.ok(!res.chordpro.includes('&hellip;'), 'Raw &hellip; must never remain');
    assert.ok(res.chordpro.includes('[B/D#]'), 'Chord tokens must remain intact');
});

test('v259 (3): routes/worship-hub-v2.js & public/js/v3-worship.js wire entity cleanup cleanly without breaking lineIdx', () => {
    const routeSrc = fs.readFileSync(path.join(ROOT, 'routes', 'worship-hub-v2.js'), 'utf8');
    assert.ok(routeSrc.includes('cleanWorshipText'), 'routes/worship-hub-v2.js must import and call cleanWorshipText');

    const v3Src = fs.readFileSync(path.join(ROOT, 'public', 'js', 'v3-worship.js'), 'utf8');
    assert.ok(v3Src.includes('cleanTextEntities: function'), 'v3-worship.js must expose cleanTextEntities');
    assert.ok(v3Src.includes("this.cleanTextEntities(song.chordpro || '').trim()"), 'renderChordProSheet must clean entities before splitting lines');
    assert.equal(v3Src.toLowerCase().includes('stage traxx'), false, 'White-label guardrail must remain intact');

    const multi = 'Line 1\nI&rsquo;m line 2\nLine&nbsp;3&colon; &ldquo;Amen&rdquo;';
    assert.equal(importer.cleanWorshipText(multi).split('\n').length, multi.split('\n').length);
});