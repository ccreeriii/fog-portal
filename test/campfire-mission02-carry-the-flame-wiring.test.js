'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');

function read(relativePath) {
    return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

const realtime = read('lib/campfire-challenge-realtime.js');
const server = read('server.js');
const html = read('public/index.html');
const client = read('public/js/campfire-carry-flame.js');
const liveClient = read('public/js/campfire-challenge-live.js');
const css = read('public/css/campfire-carry-flame.css');
const sw = read('public/sw.js');
const migration = read('migrations/20260927_campfire_mission02_carry_the_flame.sql');

test('server initializes Mission 02 schema and injects the dedicated authoritative service', () => {
    assert.match(server, /CarryTheFlameLive/);
    assert.match(server, /ensureCarryTheFlameSchema/);
    assert.match(server, /createCarryTheFlameLiveService/);
    assert.match(server, /carryTheFlameService:\s*campfireMission02CarryTheFlame/);

    assert.ok(
        server.indexOf('ensureCarryTheFlameSchema') <
        server.indexOf('await initializeCampfireChallengeRealtime()')
    );
});

test('Mission 02 realtime commands are namespaced and validate round, assignment, identity, and active device lease', () => {
    for (const command of [
        'start-stage',
        'input',
        'pass-flame',
        'pause',
        'resume',
        'reset-campfire',
        'next-stage',
        'complete',
        'sync'
    ]) {
        assert.match(
            realtime,
            new RegExp(`challenge:mission02:carry-flame:${command}`)
        );
    }

    const start = realtime.indexOf("'challenge:mission02:carry-flame:input'");
    const end = realtime.indexOf("'challenge:mission02:carry-flame:pass-flame'", start);
    const inputSection = realtime.slice(start, end);
    assert.match(inputSection, /requireControllerCommandContext/);
    assert.match(realtime, /requireSubscribedRound/);
    assert.match(realtime, /requireSubscribedAssignment/);
    assert.match(realtime, /refreshLease/);
    assert.match(realtime, /ROUND_CONTEXT_MISMATCH/);
    assert.match(realtime, /confirmed !== true/);
    assert.match(realtime, /markDisconnected/);
    assert.doesNotMatch(inputSection, /payload\.delta/);
    assert.doesNotMatch(inputSection, /payload\.(?:x|y)/);
    assert.match(realtime, /tickActive/);
    assert.match(realtime, /setInterval[\s\S]*50/);
});

test('Mission 02 migration is idempotent, indexed, constrained, and scoped to mission state', () => {
    assert.match(migration, /CREATE TABLE IF NOT EXISTS[\s\S]*carry_flame_rounds/);
    assert.match(migration, /CREATE TABLE IF NOT EXISTS[\s\S]*carry_flame_teams/);
    assert.match(migration, /CREATE TABLE IF NOT EXISTS[\s\S]*carry_flame_commands/);
    assert.match(migration, /FOREIGN KEY/);
    assert.match(migration, /CREATE INDEX IF NOT EXISTS/);
    assert.match(migration, /UNIQUE \(round_id, stage_number, campfire_id, command_id\)/);
    assert.match(migration, /UNIQUE \(round_id, stage_number, assignment_id, command_sequence\)/);
    assert.doesNotMatch(migration, /life_points/i);
});

test('mobile controller, host, projector, and immersive snapshot integration are published', () => {
    assert.match(html, /\/css\/campfire-carry-flame\.css\?v=6/);
    assert.match(html, /\/js\/campfire-carry-flame\.js\?v=12/);
    assert.match(html, /\/js\/campfire-challenge-live\.js\?v=15/);
    assert.ok(
        html.indexOf('/js/campfire-carry-flame.js?v=12') <
        html.indexOf('/js/campfire-challenge-live.js?v=15')
    );
    assert.match(liveClient, /root\.CampfireCarryFlame\.render/);
    assert.match(client, /campfireCarryFlamePrepare/);
    assert.match(client, /campfireCarryFlameStart/);
    assert.match(client, /dataset\.carryInput/);
    assert.match(client, /\u21e7 JUMP|⇧ JUMP/);
    assert.match(client, /PASS FLAME/);
    assert.match(client, /requestAnimationFrame/);
    assert.match(client, /INTERPOLATION_MS/);
    assert.match(client, /LOCAL_RECONCILIATION/);
    assert.match(client, /FLAME BEARER/);
    assert.match(client, /campfireCarryFlameProjector/);
    assert.match(client, /Together, we carry the light of Christ\./);
    assert.match(client, /textContent/);
    assert.doesNotMatch(client, /innerHTML/);
    assert.doesNotMatch(client, /insertAdjacentHTML/);
    assert.doesNotMatch(client, /Math\.random/);
    assert.match(css, /touch-action:\s*none/);
    assert.match(css, /carry-flame-dpad/);
    assert.match(css, /carry-flame-jump/);
    assert.match(css, /position:\s*sticky/);
    assert.match(css, /prefers-reduced-motion/);
});

test('publication revisions include Mission 02 assets and a new service-worker generation', () => {
    assert.match(sw, /const CACHE_NAME = 'fog-portal-v115';/);
    assert.match(sw, /\/css\/campfire-carry-flame\.css\?v=6/);
    assert.match(sw, /\/js\/campfire-carry-flame\.js\?v=12/);
});

test('Mission 01 and protected Abort transport remain present and unchanged in authority', () => {
    assert.match(realtime, /challenge:mission01:missing-flame:submit/);
    assert.match(realtime, /challenge:mission01:missing-flame:reveal/);
    assert.match(realtime, /challenge:mission01:missing-flame:next/);
    assert.match(liveClient, /renderMissingFlameLive/);
    assert.match(liveClient, /campfireChallengeAbortCurrent/);
    assert.match(liveClient, /Abort this Challenge\?/);
});
