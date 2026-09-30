'use strict';

const MISSION_ID = 'carry-the-flame';
const MISSION_GAME_KEY = 'mission.carry-the-flame';
const STAGE_DURATION_MS = 180 * 1000;
const RECONNECT_GRACE_MS = 10 * 1000;
const SIMULATION_HZ = 20;
const SIMULATION_STEP_MS = 1000 / SIMULATION_HZ;
const SHARED_SECTOR_WIDTH = 1600;
const KEEPER_BODY_SIZE = 96;
const KEEPER_SPAWN_GAP = 8;
const STAGE_ONE_LEDGE_CLEARANCE = 80;

const ROLES = deepFreeze([
    { id: 'flame-bearer', name: 'Flame Bearer', ability: 'Handle and deliver the Flame.', task: 'Carry the Flame to its objective.', depends_on: 'Pathfinder and Gatekeeper opening the safe route.', helps: 'The whole team complete the final delivery.', action: 'Pick up / Deliver' },
    { id: 'anchor', name: 'Anchor', ability: 'Brace against pushing and provide stable support.', task: 'Form the base of ladders and hold pressure points.', depends_on: 'Teammates climbing or crossing while you brace.', helps: 'Pathfinder and Flame Bearer reach high routes.', action: 'Brace' },
    { id: 'pathfinder', name: 'Pathfinder', ability: 'Reveal the safe route, hazards, and mission symbols.', task: 'Discover the correct mechanism or path.', depends_on: 'Anchor support to reach lookout points.', helps: 'Gatekeeper operate the correct mechanism.', action: 'Reveal' },
    { id: 'gatekeeper', name: 'Gatekeeper', ability: 'Operate role-restricted gates, bridges, and switches.', task: 'Open the mechanism after the route is revealed.', depends_on: 'Pathfinder information and Anchor pressure.', helps: 'Relay and Flame Bearer move onward.', action: 'Operate' },
    { id: 'relay', name: 'Relay', ability: 'Perform long handoffs and cross-Campfire transfers.', task: 'Move the Flame or assistance across gaps.', depends_on: 'Gatekeeper opening the handoff route.', helps: 'Flame Bearer receive the Flame for delivery.', action: 'Relay / Pass' }
]);

const ROLE_BY_ID = deepFreeze(Object.fromEntries(ROLES.map(role => [role.id, role])));

function assignCanonicalRoles(assignments, stageNumber) {
    const ordered = (Array.isArray(assignments) ? assignments : []).slice()
        .sort((left, right) => (Number(left.slot_number) - Number(right.slot_number)) || (Number(left.id || left.assignment_id) - Number(right.id || right.assignment_id)));
    if (ordered.length < 3 || ordered.length > 5) throw new RangeError('Role assignment requires 3–5 ordered Keepers.');
    const assigned = Object.fromEntries(ordered.map(keeper => [String(Number(keeper.id || keeper.assignment_id)), []]));
    const offset = (Math.max(1, Number(stageNumber)) - 1) % ROLES.length;
    ROLES.forEach((role, roleIndex) => {
        const keeper = ordered[(roleIndex + offset) % ordered.length];
        assigned[String(Number(keeper.id || keeper.assignment_id))].push(role.id);
    });
    return deepFreeze(assigned);
}

function buildVariantCatalog(stageNumber) {
    return Array.from({ length: 20 }, (_, index) => {
        const number = index + 1;
        return {
            id: `s${stageNumber}-v${String(number).padStart(2, '0')}`,
            seed: (stageNumber * 1000) + number,
            platform_shift_x: ((number % 5) - 2) * 12,
            flame_shift_x: (((number * 3) % 7) - 3) * 10,
            mechanism_shift_x: (((number * 5) % 7) - 3) * 8,
            clue_lane: number % 4,
            dependency_rotation: number % 5,
            validated: true
        };
    });
}

const VARIANT_CATALOGS = deepFreeze(Object.fromEntries(
    Array.from({ length: 10 }, (_, index) => [String(index + 1), buildVariantCatalog(index + 1)])
));

function cooperativeStage(number, key, title, purpose, focus) {
    const width = 2500 + ((number - 6) * 120);
    return {
        number, key, title, purpose, focus, phase: 'one-fire', mode: 'shared-unity',
        mission_goal: purpose,
        success_condition: 'Every Campfire gives and receives the required help, then all distinct Flames reach the shared Beacon.',
        formation: {
            encouragement: number === 10 ? 'One body. One mission. One Fire.' : 'No Campfire can finish alone.',
            scripture_reference: number === 10 ? 'Romans 12:5' : 'Galatians 6:2',
            transition_message: 'Give help, receive help, and move as one.'
        },
        world: { width, height: 900 }, floorY: 820,
        platforms: [
            { id: 'floor-a', x: 0, y: 820, width: 720, height: 80 },
            { id: 'shared-bridge', x: 720, y: 790, width: 300, height: 30, controlledBy: 'anchor-plate', latchId: 'gate-latch' },
            { id: 'floor-b', x: 1020, y: 820, width: width - 1020, height: 80 },
            { id: 'pathfinder-lookout', x: 360, y: 620 - ((number - 6) * 8), width: 230, height: 24 },
            { id: 'relay-ledge', x: 1320 + ((number - 6) * 25), y: 650, width: 240, height: 24 }
        ],
        walls: [],
        plates: [{ id: 'anchor-plate', x: 170, y: 804, width: 240, height: 16, requiredKeepers: 1, required_role: 'anchor' }],
        gates: [{ id: 'unity-gate', x: 1880 + ((number - 6) * 45), y: 560, width: 48, height: 260, plateId: 'anchor-plate', latchId: 'gate-latch' }],
        switches: [{ id: 'gate-latch', x: 1100, y: 770, width: 46, height: 50, latchesGateId: 'unity-gate', required_role: 'gatekeeper', requires_reveal: true }],
        hazards: [{ id: 'bridge-pit', x: 720, y: 820, width: 300, height: 80 }],
        flameBarriers: [{ id: 'relay-arch', x: 1560, y: 630, width: 40, height: 190, required_role: 'relay' }],
        flameDefinitions: [],
        beacon: { x: width - 180, y: 700, width: 82, height: 120 },
        cooperation: { kind: 'reciprocal-ring', requiredFlames: 0, requiresRoleAssistance: true }
    };
}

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
        phase: 'campfire-trials',
        mission_goal: 'Stack and move together to reach your Campfire Flame.',
        success_condition: 'Deliver the Flame to your Beacon and complete the route.',
        formation: {
            encouragement: 'Start with the people God has placed beside you.',
            scripture_reference: 'Ecclesiastes 4:9–10',
            help_unlocked_message: 'Your mission is not finished when you are done. Help someone else carry theirs.',
            help_scripture_reference: 'Galatians 6:2'
        },
        world: { width: 1600, height: 900 }, floorY: 820,
        spawns: [{ x: 90, y: 772 }, { x: 150, y: 772 }, { x: 210, y: 772 }, { x: 270, y: 772 }, { x: 330, y: 772 }],
        checkpoint: { x: 90, y: 772 },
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
        phase: 'campfire-trials',
        mission_goal: 'Reveal and open the route while an Anchor holds pressure.',
        success_condition: 'Latch the gate, deliver the Flame, and reunite.',
        formation: {
            encouragement: 'Build one another up.',
            scripture_reference: '1 Thessalonians 5:11',
            transition_message: 'Someone may hold the way open while someone else moves forward.',
            help_unlocked_message: 'The opened path can now become a path for others.'
        },
        world: { width: 1800, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 772 }, { x: 140, y: 772 }, { x: 200, y: 772 }, { x: 260, y: 772 }, { x: 320, y: 772 }],
        checkpoint: { x: 80, y: 772 },
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 760, height: 80 },
            { id: 'floor-right', x: 800, y: 820, width: 1000, height: 80 },
            { id: 'reunion-step', x: 980, y: 690, width: 220, height: 24 },
            { id: 'flame-ledge', x: 1180, y: 575, width: 210, height: 24 }
        ],
        walls: [],
        plates: [{ id: 'team-plate', x: 250, y: 804, width: 270, height: 16, dynamicRequired: 'n-minus-one', required_role: 'anchor' }],
        gates: [{ id: 'way-gate', x: 720, y: 570, width: 40, height: 250, plateId: 'team-plate', latchId: 'far-latch' }],
        switches: [{ id: 'far-latch', x: 900, y: 770, width: 46, height: 50, latchesGateId: 'way-gate', required_role: 'gatekeeper', requires_reveal: true }],
        hazards: [{ id: 'gate-gap', x: 760, y: 850, width: 40, height: 50 }],
        beacon: { x: 1480, y: 740, width: 48, height: 80 },
        exit: { x: 1680, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'n-minus-one-pressure', allPlayersRequired: true }
    },
    {
        number: 3, key: 'pass-the-flame', title: 'Pass the Flame',
        purpose: 'Receive, pass, and carry the Flame across a route no one Keeper can finish alone.',
        phase: 'campfire-trials',
        mission_goal: 'Use Relay handoffs and positioning to move the Flame across the gap.',
        success_condition: 'Pass and deliver the Flame to your Beacon.',
        formation: {
            encouragement: 'What you have received, share with others.',
            scripture_reference: '2 Timothy 2:2',
            transition_message: 'The Flame is meant to be passed.',
            help_unlocked_message: 'Carry what you received into another Campfire’s need.'
        },
        world: { width: 2100, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 772 }, { x: 140, y: 772 }, { x: 200, y: 772 }, { x: 260, y: 772 }, { x: 320, y: 772 }],
        checkpoint: { x: 80, y: 772 },
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 620, height: 80 },
            { id: 'bridge', x: 620, y: 790, width: 300, height: 30, controlledBy: 'bridge-plate', latchId: 'bridge-latch' },
            { id: 'floor-middle', x: 920, y: 820, width: 440, height: 80 },
            { id: 'receive-ledge', x: 1360, y: 650, width: 270, height: 24 },
            { id: 'floor-right', x: 1630, y: 820, width: 470, height: 80 }
        ],
        walls: [],
        flameBarriers: [{ id: 'flame-arch', x: 1320, y: 520, width: 40, height: 300 }],
        plates: [{ id: 'bridge-plate', x: 300, y: 804, width: 210, height: 16, dynamicRequired: 'half-team', required_role: 'anchor' }],
        gates: [],
        switches: [{ id: 'bridge-latch', x: 980, y: 770, width: 46, height: 50, latchesPlatformId: 'bridge', required_role: 'gatekeeper', requires_reveal: true }],
        hazards: [
            { id: 'ember-pit', x: 620, y: 820, width: 300, height: 80 },
            { id: 'handoff-pit', x: 1360, y: 820, width: 270, height: 80 }
        ],
        beacon: { x: 1810, y: 740, width: 48, height: 80 },
        exit: { x: 1980, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'pressure-stack-pass', allPlayersRequired: true }
    },
    {
        number: 4, key: 'bridge-builders', title: 'Bridge Builders',
        purpose: 'Build and hold a Campfire bridge, then transport the Flame across together.',
        phase: 'campfire-trials',
        mission_goal: 'Use Anchor support and Gatekeeper timing to carry your Campfire Flame across the bridge.',
        success_condition: 'Deliver your Campfire Flame to the Beacon.',
        formation: {
            encouragement: 'Many members. One body.',
            scripture_reference: 'Romans 12:5',
            transition_message: 'The Campfire barriers are gone. We carry one mission together.'
        },
        world: { width: 2400, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 772 }, { x: 138, y: 772 }, { x: 196, y: 772 }, { x: 254, y: 772 }, { x: 312, y: 772 }],
        checkpoint: { x: 80, y: 772 },
        flameSpawn: { x: 520, y: 470 },
        platforms: [
            { id: 'floor-left', x: 0, y: 820, width: 780, height: 80 },
            { id: 'floor-middle', x: 820, y: 820, width: 720, height: 80 },
            { id: 'floor-right', x: 1580, y: 820, width: 820, height: 80 },
            { id: 'high-flame-ledge', x: 410, y: 510, width: 230, height: 24 },
            { id: 'relay-receiver', x: 1280, y: 650, width: 230, height: 24 }
        ],
        walls: [],
        plates: [{ id: 'unity-plate', x: 900, y: 804, width: 260, height: 16, requiredKeepers: 1, required_role: 'anchor' }],
        gates: [{ id: 'unity-gate', x: 1540, y: 570, width: 40, height: 250, plateId: 'unity-plate', latchId: 'unity-latch' }],
        switches: [{ id: 'unity-latch', x: 1660, y: 770, width: 46, height: 50, latchesGateId: 'unity-gate', required_role: 'gatekeeper', requires_reveal: true }],
        hazards: [{ id: 'unity-gap-a', x: 780, y: 820, width: 40, height: 80 }, { id: 'unity-gap-b', x: 1540, y: 820, width: 40, height: 80 }],
        flameBarriers: [{ id: 'unity-relay-arch', x: 1240, y: 640, width: 40, height: 180, flameIds: ['relay-flame'] }],
        flameDefinitions: [
            { id: 'high-flame', mechanic: 'stack', x: 520, y: 470 },
            { id: 'gate-flame', mechanic: 'gate', x: 1080, y: 772 },
            { id: 'relay-flame', mechanic: 'handoff', x: 1160, y: 772 }
        ],
        beacon: { x: 2200, y: 720, width: 72, height: 100 },
        exit: { x: 2290, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'three-path-unity', requiredFlames: 3 }
    },
    {
        number: 5, key: 'campfire-summit', title: 'Campfire Summit',
        purpose: 'Combine every Campfire Trials skill and finish the friendly competition together.',
        phase: 'campfire-trials',
        mission_goal: 'Combine stacking, route discovery, mechanisms, and passing to reach the summit.',
        success_condition: 'Deliver your Campfire Flame and complete the summit route.',
        formation: {
            encouragement: 'You are the light of the world.',
            scripture_reference: 'Matthew 5:14',
            transition_message: 'Keep the fire burning. Carry the light beyond the game.'
        },
        world: { width: 2900, height: 900 }, floorY: 820,
        spawns: [{ x: 80, y: 772 }, { x: 138, y: 772 }, { x: 196, y: 772 }, { x: 254, y: 772 }, { x: 312, y: 772 }],
        checkpoint: { x: 80, y: 772 },
        flameSpawn: { x: 470, y: 460 },
        platforms: [
            { id: 'floor-a', x: 0, y: 820, width: 650, height: 80 },
            { id: 'bridge', x: 650, y: 790, width: 330, height: 30, controlledBy: 'bridge-plate', latchId: 'bridge-latch' },
            { id: 'floor-b', x: 980, y: 820, width: 560, height: 80 },
            { id: 'floor-c', x: 1590, y: 820, width: 600, height: 80 },
            { id: 'floor-d', x: 2240, y: 820, width: 660, height: 80 },
            { id: 'high-flame-ledge', x: 350, y: 500, width: 240, height: 24 },
            { id: 'relay-receiver', x: 1320, y: 640, width: 220, height: 24 },
            { id: 'final-step', x: 2420, y: 650, width: 230, height: 24 }
        ],
        walls: [],
        plates: [
            { id: 'bridge-plate', x: 180, y: 804, width: 230, height: 16, requiredKeepers: 1, required_role: 'anchor' },
            { id: 'gate-plate', x: 1050, y: 804, width: 260, height: 16, requiredKeepers: 1, required_role: 'anchor' }
        ],
        gates: [{ id: 'final-gate', x: 2190, y: 540, width: 50, height: 280, plateId: 'gate-plate', latchId: 'final-latch' }],
        switches: [
            { id: 'bridge-latch', x: 1020, y: 770, width: 46, height: 50, latchesPlatformId: 'bridge', required_role: 'gatekeeper', requires_reveal: true },
            { id: 'final-latch', x: 2300, y: 770, width: 46, height: 50, latchesGateId: 'final-gate', required_role: 'gatekeeper', requires_reveal: true }
        ],
        hazards: [
            { id: 'bridge-pit', x: 650, y: 820, width: 330, height: 80 },
            { id: 'relay-pit', x: 1540, y: 820, width: 50, height: 80 },
            { id: 'gate-pit', x: 2190, y: 820, width: 50, height: 80 }
        ],
        flameBarriers: [{ id: 'relay-arch', x: 1280, y: 630, width: 40, height: 190, flameIds: ['relay-flame', 'final-flame'] }],
        flameDefinitions: [
            { id: 'high-flame', mechanic: 'stack', x: 470, y: 460 },
            { id: 'bridge-flame', mechanic: 'bridge', x: 850, y: 750 },
            { id: 'relay-flame', mechanic: 'handoff', x: 1180, y: 772 },
            { id: 'gate-flame', mechanic: 'gate', x: 1900, y: 772 },
            { id: 'final-flame', mechanic: 'combined', x: 2050, y: 772 }
        ],
        beacon: { x: 2740, y: 700, width: 82, height: 120 },
        exit: { x: 2810, y: 690, width: 84, height: 130 },
        cooperation: { kind: 'five-flame-finale', requiredFlames: 5 }
    },
    cooperativeStage(6, 'across-the-fire', 'Across the Fire', 'Control and reveal the route another Campfire needs while they open yours.', 'Reciprocal cross-Campfire support'),
    cooperativeStage(7, 'shared-signals', 'Shared Signals', 'Share Pathfinder signals around the Campfire ring so every Gatekeeper can open the correct way.', 'Cross-Campfire information'),
    cooperativeStage(8, 'trade-the-light', 'Trade the Light', 'Request and relay each Campfire Flame through the reciprocal handoff chain.', 'Relay and communication'),
    cooperativeStage(9, 'one-bridge', 'One Bridge', 'Maintain complementary mechanisms so every Keeper and Flame can cross one shared bridge.', 'Timed complementary roles'),
    cooperativeStage(10, 'one-fire', 'One Fire', 'Complete one authoritative final objective with every Campfire and every distinct Flame.', 'Final shared mission')
]);

function variantForStage(stageNumber, variantId) {
    const catalog = VARIANT_CATALOGS[String(Number(stageNumber))] || [];
    return catalog.find(item => item.id === variantId) || catalog[0] || null;
}

function applyValidatedVariant(stage, variant) {
    if (!stage || !variant) return stage;
    stage.variant_id = variant.id;
    stage.variant_seed = variant.seed;
    stage.variant = { ...variant };
    if (stage.flameSpawn) stage.flameSpawn.x = Math.max(40, Math.min(stage.world.width - 120, stage.flameSpawn.x + variant.flame_shift_x));
    for (const item of stage.switches || []) {
        item.x = Math.max(40, Math.min(stage.world.width - item.width - 40, item.x + variant.mechanism_shift_x));
    }
    const movable = (stage.platforms || []).filter(item => !String(item.id).startsWith('floor') && !item.controlledBy);
    if (movable.length) {
        const platform = movable[variant.clue_lane % movable.length];
        platform.x = Math.max(40, Math.min(stage.world.width - platform.width - 40, platform.x + variant.platform_shift_x));
    }
    return stage;
}

function scaledStage(stageNumber, playerCount, variantId = null) {
    const count = assertPlayerCount(playerCount);
    const blueprint = STAGE_BLUEPRINTS.find(stage => stage.number === Number(stageNumber));
    if (!blueprint) return null;
    const stage = JSON.parse(JSON.stringify(blueprint));
    stage.phase ||= stage.number <= 5 ? 'campfire-trials' : 'one-fire';
    stage.mission_goal ||= stage.purpose;
    stage.success_condition ||= 'Deliver the Flame to the Beacon and complete the route together.';
    stage.variant_catalog = VARIANT_CATALOGS[String(stage.number)];
    stage.playerCount = count;
    stage.requiredKeeperIds = Array.from({ length: count }, (_, index) => index + 1);
    if (Array.isArray(stage.spawns)) {
        stage.spawns = Array.from({ length: count }, (_, index) => ({
            x: 80 + (index * (KEEPER_BODY_SIZE + KEEPER_SPAWN_GAP)),
            y: stage.floorY - KEEPER_BODY_SIZE
        }));
        stage.checkpoint = { ...stage.spawns[0] };
    }
    if (stage.number === 1) {
        const ledgeY = stage.floorY - (count * KEEPER_BODY_SIZE) - STAGE_ONE_LEDGE_CLEARANCE;
        stage.platforms.push({ id: 'flame-ledge', x: 390, y: ledgeY, width: 230, height: 24 });
        stage.flameSpawn = { x: 500, y: ledgeY - 38 };
        stage.cooperation.requiredStackHeight = count;
    } else if (stage.number === 2) {
        stage.flameSpawn = { x: 1280, y: 535 };

        const requiredPlateKeepers = count - 1;

        stage.plates[0].requiredKeepers =
            requiredPlateKeepers;

        stage.plates[0].width = Math.max(
            stage.plates[0].width,
            (requiredPlateKeepers * KEEPER_BODY_SIZE) +
                (
                    Math.max(
                        0,
                        requiredPlateKeepers - 1
                    ) *
                    KEEPER_SPAWN_GAP
                )
        );

        stage.cooperation.requiredPlateKeepers =
            requiredPlateKeepers;

    } else if (stage.number === 3) {
        stage.flameSpawn = { x: 1080, y: 772 };
        stage.plates[0].requiredKeepers = Math.max(2, Math.ceil(count / 2));
        stage.cooperation.requiredPlateKeepers = stage.plates[0].requiredKeepers;
        stage.cooperation.requiredParticipants = count;
    } else if (!stage.flameSpawn && stage.flameDefinitions?.length) {
        stage.flameSpawn = { x: stage.flameDefinitions[0].x, y: stage.flameDefinitions[0].y };
    }
    applyValidatedVariant(stage, variantForStage(stage.number, variantId));
    stage.flameCheckpoint = { ...stage.flameSpawn };
    return deepFreeze(stage);
}

function getStage(stageNumber, playerCount = 3, variantId = null) {
    return scaledStage(stageNumber, playerCount, variantId);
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

function getSharedStage(stageNumber, teams, variantId = null) {
    const number = Number(stageNumber);
    if (!Number.isInteger(number) || number < 1 || number > 10) return null;
    const selectedVariant = variantForStage(number, variantId);
    const blueprint = STAGE_BLUEPRINTS.find(stage => stage.number === number);
    const sourceTeams = Array.isArray(teams) ? teams : [];
    const roleInputsFor = team => {
        const source = sourceTeams.find(item => Number(item.campfire_id) === Number(team.campfire_id));
        if (Array.isArray(source?.assignments) && source.assignments.length) return source.assignments;
        return Array.from({ length: team.playerCount }, (_, index) => ({
            id: (team.campfire_id * 100) + index + 1,
            slot_number: index + 1
        }));
    };
    const participating = (Array.isArray(teams) ? teams : []).map((team, index) => {
        const count = assertPlayerCount(team.playerCount || team.controller_count || (team.assignments || []).length);
        const local = number <= 5 ? scaledStage(number, count, selectedVariant?.id) : null;
        const sectorWidth = local ? local.world.width : blueprint.world.width;
        const offsetX = number <= 5 ? index * sectorWidth : 0;
        const theme = getTeamTheme(index);
        return {
            campfire_id: Number(team.campfire_id),
            name: String(team.name || 'Campfire'),
            playerCount: count,
            theme,
            offset_x: offsetX,
            width: sectorWidth,
            spawns: local ? local.spawns.slice(0, count).map(spawn => offsetShape(spawn, offsetX)) : [],
            checkpoint: local ? offsetShape(local.checkpoint, offsetX) : { x: 80, y: 772 },
            flameSpawn: local ? offsetShape(local.flameSpawn, offsetX) : null,
            flameCheckpoint: local ? offsetShape(local.flameCheckpoint, offsetX) : null,
            beacon: local ? offsetShape(local.beacon, offsetX) : null,
            local
        };
    });
    if (!participating.length) throw new RangeError('A shared Carry the Flame stage requires participating Campfires.');
    if (number >= 6) {
        const totalKeepers = participating.reduce(
            (sum, team) => sum + team.playerCount,
            0
        );

        const requestedStep =
            KEEPER_BODY_SIZE +
            KEEPER_SPAWN_GAP;

        let firstSpawnX = 70;

        let availableSpan =
            blueprint.world.width -
            firstSpawnX -
            KEEPER_BODY_SIZE;

        let fittedSpawnStep =
            totalKeepers > 1
                ? Math.min(
                    requestedStep,
                    availableSpan /
                        (totalKeepers - 1)
                )
                : requestedStep;

        if (
            fittedSpawnStep <
            KEEPER_BODY_SIZE
        ) {
            firstSpawnX = 0;

            availableSpan =
                blueprint.world.width -
                KEEPER_BODY_SIZE;

            fittedSpawnStep =
                totalKeepers > 1
                    ? Math.min(
                        requestedStep,
                        availableSpan /
                            (totalKeepers - 1)
                    )
                    : requestedStep;
        }

        if (
            !Number.isFinite(
                fittedSpawnStep
            ) ||
            fittedSpawnStep <
                KEEPER_BODY_SIZE
        ) {
            throw new RangeError(
                'Shared Carry stage cannot fit all active Keepers without overlap.'
            );
        }

        let spawnIndex = 0;

        participating.forEach(team => {
            team.spawns = Array.from(
                { length: team.playerCount },
                () => ({
                    x:
                        firstSpawnX +
                        (
                            spawnIndex++ *
                            fittedSpawnStep
                        ),

                    y:
                        blueprint.floorY -
                        KEEPER_BODY_SIZE
                })
            );

            team.checkpoint = {
                ...team.spawns[0]
            };

            team.role_assignments =
                assignCanonicalRoles(
                    roleInputsFor(team),
                    number
                );
        });
        const cooperative = JSON.parse(JSON.stringify(blueprint));
        applyValidatedVariant(cooperative, selectedVariant);
        const dependencyRotation = Number(selectedVariant?.dependency_rotation || 0);
        const dependencyHop = dependencyRotation % 2 === 0 ? 1 : Math.max(1, participating.length - 1);
        const dependency_cycle = participating.map((team, index) => ({
            from_campfire_id: team.campfire_id,
            helps_campfire_id: participating[(index + dependencyHop) % participating.length].campfire_id
        }));
        cooperative.flameDefinitions = participating.map((team, index) => ({
            id: `campfire-${team.campfire_id}-flame`, mechanic: number === 10 ? 'combined' : number >= 8 ? 'handoff' : 'gate',
            campfire_id: team.campfire_id,
            required_helper_campfire_id: dependency_cycle.find(link => Number(link.helps_campfire_id) === Number(team.campfire_id))?.from_campfire_id,
            x: 500 + (index * 110), y: 570
        }));
        cooperative.cooperation.requiredFlames = cooperative.flameDefinitions.length;
        return deepFreeze({
            ...cooperative,
            shared_world: true,
            mode: 'shared-unity',
            teams: participating,
            dependency_cycle,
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
        team.role_assignments = assignCanonicalRoles(roleInputsFor(team), number);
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
        ,variant_id: selectedVariant?.id || null
        ,variant_seed: selectedVariant?.seed || null
        ,phase: 'campfire-trials'
        ,mission_goal: blueprint.mission_goal || blueprint.purpose
        ,success_condition: blueprint.success_condition || 'Deliver the Flame to the Beacon and finish together.'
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
    badgeFoundation: { badgeKey: 'carry-the-flame', requiredFullMissionStages: 10, stageOneAwardsBadge: false, separateFromLifePoints: true },
    scoring: { completedStageBase: 10000, remainingWholeSecondBonus: 10, retryPenalty: 250, minimumCompletedStageScore: 9000, unfinishedStageScore: 0, separateFromLifePoints: true, clientMayRequestScoreDelta: false },
    roundPlan: STAGE_BLUEPRINTS.map(stage => ({ key: stage.key, order: stage.number, title: stage.title, learningMode: 'cooperative-platforming', controllerMode: 'keeper-platform-controls', audienceMode: 'campfire-coaching' })),
    stageDurationMs: STAGE_DURATION_MS,
    reconnectGraceMs: RECONNECT_GRACE_MS,
    simulationHz: SIMULATION_HZ
});

module.exports = Object.freeze({
    ...mission, MISSION_ID, MISSION_GAME_KEY, STAGE_DURATION_MS, RECONNECT_GRACE_MS,
    SIMULATION_HZ, SIMULATION_STEP_MS, STAGES: STAGE_BLUEPRINTS,
    TEAM_THEMES, SHARED_SECTOR_WIDTH, KEEPER_BODY_SIZE, KEEPER_SPAWN_GAP,
    ROLES, ROLE_BY_ID, VARIANT_CATALOGS,
    getTeamTheme, initialsForName, safeProfilePicture, assignCanonicalRoles, variantForStage,
    getStage, getSharedStage, scaledStage, assertPlayerCount, calculateStageScore, rankResults
});
