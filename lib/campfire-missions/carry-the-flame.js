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
        number: 3, key: 'light-the-beacon', title: 'Light the Beacon',
        purpose: 'Stack, bridge the hazard, pass the Flame, and bring every Keeper through the Exit.',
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
    } else {
        stage.flameSpawn = { x: 1080, y: 772 };
        stage.plates[0].requiredKeepers = Math.max(2, Math.ceil(count / 2));
        stage.cooperation.requiredPlateKeepers = stage.plates[0].requiredKeepers;
        stage.cooperation.requiredParticipants = count;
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
    if (Number(stageNumber) !== 1) return null;
    const participating = (Array.isArray(teams) ? teams : []).map((team, index) => {
        const count = assertPlayerCount(team.playerCount || team.controller_count || (team.assignments || []).length);
        const local = scaledStage(1, count);
        const offsetX = index * SHARED_SECTOR_WIDTH;
        const theme = getTeamTheme(index);
        return {
            campfire_id: Number(team.campfire_id),
            name: String(team.name || 'Campfire'),
            playerCount: count,
            theme,
            offset_x: offsetX,
            width: SHARED_SECTOR_WIDTH,
            spawns: local.spawns.slice(0, count).map(spawn => offsetShape(spawn, offsetX)),
            checkpoint: offsetShape(local.checkpoint, offsetX),
            flameSpawn: offsetShape(local.flameSpawn, offsetX),
            flameCheckpoint: offsetShape(local.flameCheckpoint, offsetX),
            beacon: offsetShape(local.beacon, offsetX),
            platforms: local.platforms.map(item => offsetShape(item, offsetX, { id: `${team.campfire_id}:${item.id}`, campfire_id: Number(team.campfire_id) })),
            walls: local.walls.map(item => offsetShape(item, offsetX, { id: `${team.campfire_id}:${item.id}`, campfire_id: Number(team.campfire_id) })),
            hazards: local.hazards.map(item => offsetShape(item, offsetX, { id: `${team.campfire_id}:${item.id}`, campfire_id: Number(team.campfire_id) }))
        };
    });
    if (!participating.length) throw new RangeError('A shared Stage 1 requires participating Campfires.');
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
        number: 1,
        key: 'reach-together-shared',
        title: 'Reach Together',
        shared_world: true,
        world: { width: participating.length * SHARED_SECTOR_WIDTH, height: 900 },
        floorY: 820,
        teams: participating,
        platforms: participating.flatMap(team => team.platforms),
        walls: participating.flatMap(team => team.walls),
        hazards: participating.flatMap(team => team.hazards),
        boundaries,
        formation: STAGE_BLUEPRINTS[0].formation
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
