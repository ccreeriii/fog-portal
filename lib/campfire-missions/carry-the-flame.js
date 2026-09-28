'use strict';

const MISSION_ID = 'carry-the-flame';
const MISSION_GAME_KEY = 'mission.carry-the-flame';
const STAGE_DURATION_MS = 180 * 1000;
const RECONNECT_GRACE_MS = 10 * 1000;
const SIMULATION_HZ = 20;
const SIMULATION_STEP_MS = 1000 / SIMULATION_HZ;
const SHARED_SECTOR_WIDTH = 1600;

const TEAM_THEMES = deepFreeze([
    { id: 'green', label: 'Green', primary: '#2fbf71', accent: '#d8ffe8', symbol: '◆' },
    { id: 'blue', label: 'Blue', primary: '#3f8cff', accent: '#dceaff', symbol: '●' },
    { id: 'gold', label: 'Gold', primary: '#d99b20', accent: '#fff0bd', symbol: '▲' },
    { id: 'violet', label: 'Violet', primary: '#9b6dff', accent: '#eee5ff', symbol: '■' }
]);

function deepFreeze(value) {
    if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
    Object.values(value).forEach(deepFreeze);
    return Object.freeze(value);
}

function assertPlayerCount(playerCount) {
    const count = Number(playerCount);
    if (!Number.isSafeInteger(count) || count < 3 || count > 5) {
        throw new RangeError('Carry the Flame requires 3–5 active controllers per Campfire.');
    }
    return count;
}

const STAGE_BLUEPRINTS = deepFreeze([
    {
        number: 1, key: 'reach-together', title: 'Reach Together',
        purpose: 'Start with the people God has placed beside you. Stack together, reach your Flame, and light your Beacon.',
        formation: {
            encouragement: 'Start with the people God has placed beside you.',
            scripture_reference: 'Ecclesiastes 4:9–10',
            help_unlocked_message: 'Your mission is not finished when you are done. Help someone else carry theirs.',
            help_scripture_reference: 'Galatians 6:2'
        },
        world: { width: 1600, height: 900 }, floorY: 820,
        spawns: [{ x: 90, y: 762 }, { x: 150, y: 762 }, { x: 210, y: 762 }, { x: 270, y: 762 }, { x: 330, y: 762 }],
        checkpoint: { x: 90, y: 762 },
        platforms: [
            { id: 'floor', x: 0, y: 820, width: 1600, height: 80 },
            { id: 'middle-step', x: 720, y: 710, width: 210, height: 24 },
            { id: 'beacon-step', x: 1080, y: 650, width: 230, height: 24 }
        ],
        walls: [], plates: [], gates: [], switches: [], hazards: [],
        beacon: { x: 1215, y: 570, width: 48, height: 80 },
        exit: { x: 1480, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'keeper-stack', allPlayersRequired: true }
    },
    {
        number: 2, key: 'open-the-way', title: 'Open the Way',
        purpose: 'Hold the pressure plate, latch the route open, reunite, and carry the Flame home.',
        formation: {
            encouragement: 'Build one another up.',
            scripture_reference: '1 Thessalonians 5:11',
            transition_message: 'Someone may hold the way open while someone else moves forward.',
            help_unlocked_message: 'The opened path can now become a path for others.'
        },
        world: { width: 1800, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 762 }, { x: 140, y: 762 }, { x: 200, y: 762 }, { x: 260, y: 762 }, { x: 320, y: 762 }],
        checkpoint: { x: 80, y: 762 },
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 760, height: 80 },
            { id: 'floor-right', x: 800, y: 820, width: 1000, height: 80 },
            { id: 'reunion-step', x: 980, y: 690, width: 220, height: 24 },
            { id: 'flame-ledge', x: 1180, y: 575, width: 210, height: 24 }
        ],
        walls: [],
        plates: [{ id: 'team-plate', x: 250, y: 804, width: 270, height: 16, dynamicRequired: 'n-minus-one' }],
        gates: [{ id: 'way-gate', x: 720, y: 570, width: 40, height: 250, plateId: 'team-plate', latchId: 'far-latch' }],
        switches: [{ id: 'far-latch', x: 900, y: 770, width: 46, height: 50, latchesGateId: 'way-gate' }],
        hazards: [{ id: 'gate-gap', x: 760, y: 850, width: 40, height: 50 }],
        beacon: { x: 1480, y: 740, width: 48, height: 80 },
        exit: { x: 1680, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'n-minus-one-pressure', allPlayersRequired: true }
    },
    {
        number: 3, key: 'pass-the-flame', title: 'Pass the Flame',
        purpose: 'Receive, pass, and carry the Flame across a route no one Keeper can finish alone.',
        formation: {
            encouragement: 'What you have received, share with others.',
            scripture_reference: '2 Timothy 2:2',
            transition_message: 'The Flame is meant to be passed.',
            help_unlocked_message: 'Carry what you received into another Campfire’s need.'
        },
        world: { width: 2100, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 762 }, { x: 140, y: 762 }, { x: 200, y: 762 }, { x: 260, y: 762 }, { x: 320, y: 762 }],
        checkpoint: { x: 80, y: 762 },
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 620, height: 80 },
            { id: 'bridge', x: 620, y: 790, width: 300, height: 30, controlledBy: 'bridge-plate', latchId: 'bridge-latch' },
            { id: 'floor-middle', x: 920, y: 820, width: 440, height: 80 },
            { id: 'receive-ledge', x: 1360, y: 650, width: 270, height: 24 },
            { id: 'floor-right', x: 1630, y: 820, width: 470, height: 80 }
        ],
        walls: [],
        flameBarriers: [{ id: 'flame-arch', x: 1320, y: 650, width: 40, height: 170 }],
        plates: [{ id: 'bridge-plate', x: 300, y: 804, width: 210, height: 16, dynamicRequired: 'half-team' }],
        gates: [],
        switches: [{ id: 'bridge-latch', x: 980, y: 770, width: 46, height: 50, latchesPlatformId: 'bridge' }],
        hazards: [
            { id: 'ember-pit', x: 620, y: 820, width: 300, height: 80 },
            { id: 'handoff-pit', x: 1360, y: 820, width: 270, height: 80 }
        ],
        beacon: { x: 1810, y: 740, width: 48, height: 80 },
        exit: { x: 1980, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'pressure-stack-pass', allPlayersRequired: true }
    },
    {
        number: 4, key: 'one-fire', title: 'One Fire',
        purpose: 'Every Keeper becomes one shared team and carries three different Flames to one Beacon.',
        formation: {
            encouragement: 'Many members. One body.',
            scripture_reference: 'Romans 12:5',
            transition_message: 'The Campfire barriers are gone. We carry one mission together.'
        },
        mode: 'shared-unity', world: { width: 2400, height: 900 }, floorY: 820,
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 780, height: 80 },
            { id: 'floor-middle', x: 820, y: 820, width: 720, height: 80 },
            { id: 'floor-right', x: 1580, y: 820, width: 820, height: 80 },
            { id: 'high-flame-ledge', x: 410, y: 610, width: 230, height: 24 },
            { id: 'relay-receiver', x: 1280, y: 650, width: 230, height: 24 }
        ],
        walls: [],
        plates: [{ id: 'unity-plate', x: 900, y: 804, width: 260, height: 16, requiredKeepers: 2 }],
        gates: [{ id: 'unity-gate', x: 1540, y: 570, width: 40, height: 250, plateId: 'unity-plate', latchId: 'unity-latch' }],
        switches: [{ id: 'unity-latch', x: 1660, y: 770, width: 46, height: 50, latchesGateId: 'unity-gate' }],
        hazards: [{ id: 'unity-gap-a', x: 780, y: 820, width: 40, height: 80 }, { id: 'unity-gap-b', x: 1540, y: 820, width: 40, height: 80 }],
        flameBarriers: [{ id: 'unity-relay-arch', x: 1240, y: 640, width: 40, height: 180, flameIds: ['relay-flame'] }],
        flameDefinitions: [
            { id: 'high-flame', mechanic: 'stack', x: 520, y: 570 },
            { id: 'gate-flame', mechanic: 'gate', x: 1080, y: 772 },
            { id: 'relay-flame', mechanic: 'handoff', x: 1160, y: 772 }
        ],
        beacon: { x: 2200, y: 720, width: 72, height: 100 },
        cooperation: { kind: 'three-path-unity', requiredFlames: 3 }
    },
    {
        number: 5, key: 'carry-it-together', title: 'Carry It Together',
        purpose: 'Use every lesson together and bring all five Flames to the final Beacon.',
        formation: {
            encouragement: 'You are the light of the world.',
            scripture_reference: 'Matthew 5:14',
            transition_message: 'Keep the fire burning. Carry the light beyond the game.'
        },
        mode: 'shared-unity', world: { width: 2900, height: 900 }, floorY: 820,
        platforms: [
            { id: 'floor-a', x: 0, y: 820, width: 650, height: 80 },
            { id: 'bridge', x: 650, y: 790, width: 330, height: 30, controlledBy: 'bridge-plate', latchId: 'bridge-latch' },
            { id: 'floor-b', x: 980, y: 820, width: 560, height: 80 },
            { id: 'floor-c', x: 1590, y: 820, width: 600, height: 80 },
            { id: 'floor-d', x: 2240, y: 820, width: 660, height: 80 },
            { id: 'high-flame-ledge', x: 350, y: 560, width: 240, height: 24 },
            { id: 'relay-receiver', x: 1320, y: 640, width: 220, height: 24 },
            { id: 'final-step', x: 2420, y: 650, width: 230, height: 24 }
        ],
        walls: [],
        plates: [
            { id: 'bridge-plate', x: 180, y: 804, width: 230, height: 16, requiredKeepers: 2 },
            { id: 'gate-plate', x: 1050, y: 804, width: 260, height: 16, requiredKeepers: 2 }
        ],
        gates: [{ id: 'final-gate', x: 2190, y: 540, width: 50, height: 280, plateId: 'gate-plate', latchId: 'final-latch' }],
        switches: [
            { id: 'bridge-latch', x: 1020, y: 770, width: 46, height: 50, latchesPlatformId: 'bridge' },
            { id: 'final-latch', x: 2300, y: 770, width: 46, height: 50, latchesGateId: 'final-gate' }
        ],
        hazards: [
            { id: 'bridge-pit', x: 650, y: 820, width: 330, height: 80 },
            { id: 'relay-pit', x: 1540, y: 820, width: 50, height: 80 },
            { id: 'gate-pit', x: 2190, y: 820, width: 50, height: 80 }
        ],
        flameBarriers: [{ id: 'relay-arch', x: 1280, y: 630, width: 40, height: 190, flameIds: ['relay-flame', 'final-flame'] }],
        flameDefinitions: [
            { id: 'high-flame', mechanic: 'stack', x: 470, y: 520 },
            { id: 'bridge-flame', mechanic: 'bridge', x: 850, y: 750 },
            { id: 'relay-flame', mechanic: 'handoff', x: 1180, y: 772 },
            { id: 'gate-flame', mechanic: 'gate', x: 1900, y: 772 },
            { id: 'final-flame', mechanic: 'combined', x: 2050, y: 772 }
        ],
        beacon: { x: 2740, y: 700, width: 82, height: 120 },
        cooperation: { kind: 'five-flame-finale', requiredFlames: 5 }
    }
]);

function scaledStage(stageNumber, playerCount) {
    const count = assertPlayerCount(playerCount);
    const blueprint = STAGE_BLUEPRINTS.find(stage => stage.number === Number(stageNumber));
    if (!blueprint) return null;
    const stage = JSON.parse(JSON.stringify(blueprint));
    stage.playerCount = count;
    stage.requiredKeeperIds = Array.from({ length: count }, (_, index) => index + 1);
    if (stage.number === 1) {
        const ledgeY = stage.floorY - (count * 58) - 24;
        stage.platforms.push({ id: 'flame-ledge', x: 390, y: ledgeY, width: 230, height: 24 });
        stage.flameSpawn = { x: 500, y: ledgeY - 38 };
        stage.cooperation.requiredStackHeight = count;
    } else if (stage.number === 2) {
        stage.flameSpawn = { x: 1280, y: 535 };
        stage.plates[0].requiredKeepers = count - 1;
        stage.cooperation.requiredPlateKeepers = count - 1;
    } else if (stage.number === 3) {
        stage.flameSpawn = { x: 1080, y: 772 };
        stage.plates[0].requiredKeepers = Math.max(2, Math.ceil(count / 2));
        stage.cooperation.requiredPlateKeepers = stage.plates[0].requiredKeepers;
        stage.cooperation.requiredParticipants = count;
    } else {
        stage.flameSpawn = { x: stage.flameDefinitions[0].x, y: stage.flameDefinitions[0].y };
    }
    stage.flameCheckpoint = { ...stage.flameSpawn };
    return deepFreeze(stage);
}

function getStage(stageNumber, playerCount = 3) {
    return scaledStage(stageNumber, playerCount);
}

function initialsForName(name) {
    const ignored = new Set(['de', 'del', 'dela', 'la', 'las', 'los', 'van', 'von', 'jr', 'sr']);
    const words = String(name || '').trim().split(/\s+/u)
        .map(word => word.replace(/[^\p{L}\p{N}]/gu, ''))
        .filter(Boolean);
    if (!words.length) return '?';
    const meaningful = words.filter((word, index) => index === 0 || !ignored.has(word.toLowerCase()));
    return meaningful.slice(0, 2).map(word => [...word][0].toUpperCase()).join('');
}

function safeProfilePicture(value) {
    const source = typeof value === 'string' ? value.trim() : '';
    if (!source || source.length > 2048 || /[\u0000-\u001f]/u.test(source)) return null;
    if (source.startsWith('/') && !source.startsWith('//')) return source;
    try {
        const parsed = new URL(source);
        return ['http:', 'https:'].includes(parsed.protocol) ? source : null;
    } catch {
        return null;
    }
}

function getTeamTheme(index) {
    return TEAM_THEMES[Math.abs(Number(index) || 0) % TEAM_THEMES.length];
}

function offsetShape(shape, offsetX, extra = {}) {
    return { ...shape, ...extra, x: Number(shape.x) + offsetX };
}

function getSharedStage(stageNumber, teams) {
    const number = Number(stageNumber);
    if (!Number.isInteger(number) || number < 1 || number > 5) return null;
    const blueprint = STAGE_BLUEPRINTS.find(stage => stage.number === number);
    const participating = (Array.isArray(teams) ? teams : []).map((team, index) => {
        const count = assertPlayerCount(team.playerCount || team.controller_count || (team.assignments || []).length);
        const local = number <= 3 ? scaledStage(number, count) : null;
        const sectorWidth = local ? local.world.width : blueprint.world.width;
        const offsetX = number <= 3 ? index * sectorWidth : 0;
        const theme = getTeamTheme(index);
        return {
            campfire_id: Number(team.campfire_id),
            name: String(team.name || 'Campfire'),
            playerCount: count,
            theme,
            offset_x: offsetX,
            width: sectorWidth,
            spawns: local ? local.spawns.slice(0, count).map(spawn => offsetShape(spawn, offsetX)) : [],
            checkpoint: local ? offsetShape(local.checkpoint, offsetX) : { x: 80, y: 762 },
            flameSpawn: local ? offsetShape(local.flameSpawn, offsetX) : null,
            flameCheckpoint: local ? offsetShape(local.flameCheckpoint, offsetX) : null,
            beacon: local ? offsetShape(local.beacon, offsetX) : null,
            local
        };
    });
    if (!participating.length) throw new RangeError('A shared Carry the Flame stage requires participating Campfires.');
    if (number >= 4) {
        let spawnIndex = 0;
        participating.forEach(team => {
            team.spawns = Array.from({ length: team.playerCount }, () => ({ x: 70 + (spawnIndex++ * 58), y: 762 }));
            team.checkpoint = { ...team.spawns[0] };
        });
        return deepFreeze({
            ...JSON.parse(JSON.stringify(blueprint)),
            shared_world: true,
            mode: 'shared-unity',
            teams: participating,
            boundaries: [],
            shared_beacon: { ...blueprint.beacon },
            golden_unity_theme: { primary: '#ffad32', accent: '#fff1b8', symbol: '🔥' }
        });
    }
    const prefix = (team, value) => value ? `${team.campfire_id}:${value}` : value;
    for (const team of participating) {
        const local = team.local;
        team.platforms = local.platforms.map(item => offsetShape(item, team.offset_x, {
            id: prefix(team, item.id), campfire_id: team.campfire_id,
            controlledBy: prefix(team, item.controlledBy), latchId: prefix(team, item.latchId)
        }));
        team.walls = local.walls.map(item => offsetShape(item, team.offset_x, { id: prefix(team, item.id), campfire_id: team.campfire_id }));
        team.hazards = local.hazards.map(item => offsetShape(item, team.offset_x, { id: prefix(team, item.id), campfire_id: team.campfire_id }));
        team.plates = local.plates.map(item => offsetShape(item, team.offset_x, { id: prefix(team, item.id), campfire_id: team.campfire_id }));
        team.gates = local.gates.map(item => offsetShape(item, team.offset_x, {
            id: prefix(team, item.id), campfire_id: team.campfire_id,
            plateId: prefix(team, item.plateId), latchId: prefix(team, item.latchId)
        }));
        team.switches = local.switches.map(item => offsetShape(item, team.offset_x, {
            id: prefix(team, item.id), campfire_id: team.campfire_id,
            latchesGateId: prefix(team, item.latchesGateId), latchesPlatformId: prefix(team, item.latchesPlatformId)
        }));
        team.flameBarriers = (local.flameBarriers || []).map(item => offsetShape(item, team.offset_x, { id: prefix(team, item.id), campfire_id: team.campfire_id }));
        delete team.local;
    }
    const boundaries = participating.slice(1).map((team, index) => ({
        id: `team-boundary-${index + 1}`,
        x: team.offset_x - 18,
        y: 0,
        width: 36,
        height: 820,
        left_campfire_id: participating[index].campfire_id,
        right_campfire_id: team.campfire_id,
        team_restricted: true
    }));
    return deepFreeze({
        number,
        key: `${blueprint.key}-shared`,
        title: blueprint.title,
        shared_world: true,
        mode: 'local-help',
        world: { width: participating.reduce((sum, team) => sum + team.width, 0), height: 900 },
        floorY: 820,
        teams: participating,
        platforms: participating.flatMap(team => team.platforms),
        walls: participating.flatMap(team => team.walls),
        hazards: participating.flatMap(team => team.hazards),
        plates: participating.flatMap(team => team.plates),
        gates: participating.flatMap(team => team.gates),
        switches: participating.flatMap(team => team.switches),
        flameBarriers: participating.flatMap(team => team.flameBarriers),
        boundaries,
        formation: blueprint.formation,
        cooperation: blueprint.cooperation
    });
}

function calculateStageScore({ remainingMs, retryCount, completed = true }) {
    if (!completed) return 0;
    const remainingWholeSeconds = Math.max(0, Math.floor(Number(remainingMs) / 1000));
    const retries = Math.max(0, Math.floor(Number(retryCount) || 0));
    return Math.max(9000, 10000 + (remainingWholeSeconds * 10) - (retries * 250));
}

function rankResults(teams) {
    const sorted = (Array.isArray(teams) ? teams : []).map(team => ({
        ...team,
        total_score: Number(team.total_score || 0),
        total_retries: Number(team.total_retries || 0),
        total_elapsed_ms: Number(team.total_elapsed_ms || 0)
    })).sort((left, right) =>
        (right.total_score - left.total_score) ||
        (left.total_retries - right.total_retries) ||
        (left.total_elapsed_ms - right.total_elapsed_ms) ||
        (Number(left.campfire_id) - Number(right.campfire_id))
    );
    const ranked = [];
    sorted.forEach((team, index) => {
        const previous = ranked[index - 1];
        const tied = Boolean(previous && previous.total_score === team.total_score && previous.total_retries === team.total_retries && previous.total_elapsed_ms === team.total_elapsed_ms);
        ranked.push({ ...team, rank: tied ? previous.rank : index + 1, tied });
    });
    ranked.forEach((team, index) => {
        if (ranked[index + 1] && ranked[index + 1].rank === team.rank) team.tied = true;
    });
    return ranked;
}

const mission = deepFreeze({
    id: MISSION_ID, gameKey: MISSION_GAME_KEY, title: 'Carry the Flame',
    subtitle: 'Together, we carry the light of Christ.',
    canonicalDeclaration: 'Together, we carry the light of Christ.',
    formationGoal: 'Campfires practice patient coordination, shared responsibility, and carrying Christ’s light together.',
    stages: STAGE_BLUEPRINTS,
    sourceChallenges: STAGE_BLUEPRINTS.map(stage => ({ key: stage.key, title: stage.title, prompt: stage.purpose, response: 'Move together, carry the shared Flame to the Beacon, and leave no Keeper behind.' })),
    representatives: { minimumPerCampfire: 3, preferredPerCampfire: 5, maximumPerCampfire: 5, rotateBetweenRounds: true, rotationPriority: 'unrepresented-first' },
    audienceParticipation: { campfireCoaching: true, passiveSpectatorMode: false },
    badgeFoundation: { badgeKey: 'carry-the-flame', requiredFullMissionStages: 5, stageOneAwardsBadge: false, separateFromLifePoints: true },
    scoring: { completedStageBase: 10000, remainingWholeSecondBonus: 10, retryPenalty: 250, minimumCompletedStageScore: 9000, unfinishedStageScore: 0, separateFromLifePoints: true, clientMayRequestScoreDelta: false },
    roundPlan: STAGE_BLUEPRINTS.map(stage => ({ key: stage.key, order: stage.number, title: stage.title, learningMode: 'cooperative-platforming', controllerMode: 'keeper-platform-controls', audienceMode: 'campfire-coaching' })),
    stageDurationMs: STAGE_DURATION_MS,
    reconnectGraceMs: RECONNECT_GRACE_MS,
    simulationHz: SIMULATION_HZ
});

module.exports = Object.freeze({
    ...mission, MISSION_ID, MISSION_GAME_KEY, STAGE_DURATION_MS, RECONNECT_GRACE_MS,
    SIMULATION_HZ, SIMULATION_STEP_MS, STAGES: STAGE_BLUEPRINTS,
    TEAM_THEMES, SHARED_SECTOR_WIDTH, getTeamTheme, initialsForName, safeProfilePicture,
    getStage, getSharedStage, scaledStage, assertPlayerCount, calculateStageScore, rankResults
});
