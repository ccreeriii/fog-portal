'use strict';

const PLAYER_WIDTH = 96;
const PLAYER_HEIGHT = 96;
const RUN_SPEED = 250;
const JUMP_IMPULSE = 960;
const GRAVITY = 1800;
const MAX_FALL_SPEED = 900;
const PASS_RANGE = 267;
const RESPAWN_DELAY_MS = 650;

function normalizeAssignments(assignments) {
    if (!Array.isArray(assignments)) return [];
    return assignments.map(assignment => ({
        assignment_id: Number(assignment.id || assignment.assignment_id),
        youth_id: Number(assignment.youth_id),
        slot_number: Number(assignment.slot_number)
    })).filter(assignment =>
        Number.isSafeInteger(assignment.assignment_id) && assignment.assignment_id > 0 &&
        Number.isSafeInteger(assignment.youth_id) && assignment.youth_id > 0 &&
        Number.isSafeInteger(assignment.slot_number) && assignment.slot_number >= 1 && assignment.slot_number <= 5
    ).sort((left, right) => left.slot_number - right.slot_number);
}

function createInitialState(stage, assignments) {
    const controllers = normalizeAssignments(assignments);
    if (!stage || controllers.length < 3 || controllers.length > 5) {
        throw new Error('A scaled stage and 3–5 valid assignments are required.');
    }
    const keepers = controllers.map((controller, index) => {
        const spawn = stage.spawns[index];
        return {
            ...controller, x: spawn.x, y: spawn.y, vx: 0, vy: 0,
            width: PLAYER_WIDTH, height: PLAYER_HEIGHT, grounded: true,
            support_assignment_id: null,
            spawn_x: spawn.x, spawn_y: spawn.y,
            safe_x: spawn.x, safe_y: spawn.y,
            disconnected_at_ms: null, disconnected_expired: false,
            respawning_until_ms: null, exited: false, required_for_exit: true
        };
    });
    return {
        version: 2,
        keepers,
        flame: {
            bearer_assignment_id: null, x: stage.flameSpawn.x, y: stage.flameSpawn.y,
            origin_x: stage.flameSpawn.x, origin_y: stage.flameSpawn.y,
            checkpoint_x: stage.flameCheckpoint.x, checkpoint_y: stage.flameCheckpoint.y
        },
        inputs: Object.fromEntries(keepers.map(keeper => [String(keeper.assignment_id), { left: false, right: false, jump_buffered: false }])),
        plates: {}, latched_switches: {}, beacon_lit: false, exit_open: false,
        retry_count: 0, completed: false, completed_at_ms: null,
        message: 'Help each other reach the Flame.'
    };
}

function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
}

function overlaps(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x &&
        a.y < b.y + b.height && a.y + a.height > b.y;
}

function horizontalOverlap(a, b, margin = 2) {
    return a.x + a.width - margin > b.x && a.x + margin < b.x + b.width;
}

function keeperCenter(keeper) {
    return { x: keeper.x + (keeper.width / 2), y: keeper.y + (keeper.height / 2) };
}

function keeperHasRole(keeper, roleId) {
    return Array.isArray(keeper?.roles) && keeper.roles.includes(roleId);
}

function activePlatform(state, platform) {
    return !platform.controlledBy || Boolean(
        state.plates[platform.controlledBy] ||
        state.latched_switches[platform.latchId]
    );
}

function gateIsOpen(state, gate) {
    return Boolean(state.latched_switches[gate.latchId] || state.plates[gate.plateId]);
}

function staticSolids(stage, state, keeper) {
    return [
        ...stage.platforms.filter(platform => activePlatform(state, platform)),
        ...stage.walls,
        ...(Number(state.flame.bearer_assignment_id) === Number(keeper.assignment_id)
            ? (stage.flameBarriers || [])
            : []),
        ...stage.gates.filter(gate => !gateIsOpen(state, gate))
    ];
}

function updatePressureState(stage, state) {
    for (const plate of stage.plates) {
        const standing = state.keepers.filter(keeper =>
            !keeper.exited && keeper.respawning_until_ms === null && keeper.disconnected_at_ms === null &&
            keeper.x + (keeper.width / 2) >= plate.x &&
            keeper.x + (keeper.width / 2) <= plate.x + plate.width &&
            Math.abs((keeper.y + keeper.height) - (plate.y + plate.height)) <= 8
        ).length;
        state.plates[plate.id] = standing >= Number(plate.requiredKeepers || 1);
    }
}

function resolveHorizontal(keeper, previousX, solids) {
    for (const solid of solids) {
        if (!overlaps(keeper, solid)) continue;
        if (keeper.vx > 0 && previousX + keeper.width <= solid.x + 2) keeper.x = solid.x - keeper.width;
        else if (keeper.vx < 0 && previousX >= solid.x + solid.width - 2) keeper.x = solid.x + solid.width;
        else keeper.x = previousX;
        keeper.vx = 0;
    }
}

function resolveVertical(keeper, previousY, solids) {
    keeper.grounded = false;
    keeper.support_assignment_id = null;
    for (const solid of solids) {
        if (!overlaps(keeper, solid)) continue;
        if (keeper.vy >= 0 && previousY + keeper.height <= solid.y + 4) {
            keeper.y = solid.y - keeper.height;
            keeper.vy = 0;
            keeper.grounded = true;
        } else if (keeper.vy < 0 && previousY >= solid.y + solid.height - 4) {
            keeper.y = solid.y + solid.height;
            keeper.vy = 0;
        } else {
            keeper.y = previousY;
            keeper.vy = 0;
        }
    }
}

function verticallyOverlaps(left, right) {
    return left.y < right.y + right.height && left.y + left.height > right.y;
}

/*
 * Horizontal Keeper movement is resolved before vertical integration. A
 * Keeper may push a bounded chain of other Keepers, but each body is still
 * clipped by the authoritative world solids. Assignment ordering makes the
 * result deterministic and the active-id guard caps recursion at the number
 * of Keepers in the stage.
 */
function boundedHorizontalMove(stage, state, keeper, requestedDelta, solidsFor, activeIds = new Set()) {
    if (!requestedDelta || activeIds.has(keeper.assignment_id)) return 0;
    activeIds.add(keeper.assignment_id);
    const direction = Math.sign(requestedDelta);
    let allowed = requestedDelta;

    for (const solid of solidsFor(keeper)) {
        if (!verticallyOverlaps(keeper, solid)) continue;
        if (direction > 0 && keeper.x + keeper.width <= solid.x + 0.001) {
            allowed = Math.min(allowed, solid.x - (keeper.x + keeper.width));
        } else if (direction < 0 && keeper.x >= solid.x + solid.width - 0.001) {
            allowed = Math.max(allowed, (solid.x + solid.width) - keeper.x);
        }
    }

    if (direction > 0) allowed = Math.min(allowed, stage.world.width - keeper.width - keeper.x);
    else allowed = Math.max(allowed, -keeper.x);

    const contacts = state.keepers.filter(other =>
        other.assignment_id !== keeper.assignment_id && !other.exited &&
        other.respawning_until_ms === null && verticallyOverlaps(keeper, other) &&
        (direction > 0
            ? other.x >= keeper.x + keeper.width - 0.001 && other.x < keeper.x + keeper.width + allowed + 0.001
            : other.x + other.width <= keeper.x + 0.001 && other.x + other.width > keeper.x + allowed - 0.001)
    ).sort((left, right) => direction > 0
        ? (left.x - right.x) || (left.assignment_id - right.assignment_id)
        : (right.x - left.x) || (left.assignment_id - right.assignment_id));

    const contact = contacts[0];
    if (contact) {
        const gap = direction > 0
            ? Math.max(0, contact.x - (keeper.x + keeper.width))
            : Math.min(0, (contact.x + contact.width) - keeper.x);
        const pushed = contact.anchor_active && keeperHasRole(contact, 'anchor')
            ? 0
            : boundedHorizontalMove(stage, state, contact, allowed - gap, solidsFor, activeIds);
        allowed = gap + pushed;
    }

    keeper.x += allowed;
    if (Math.abs(allowed - requestedDelta) > 0.001) keeper.vx = 0;
    activeIds.delete(keeper.assignment_id);
    return allowed;
}

function resolveKeeperBodies(stage, state, previousById, deltaXById, solidsFor) {
    const keepers = state.keepers.filter(keeper => !keeper.exited && keeper.respawning_until_ms === null)
        .sort((left, right) => left.assignment_id - right.assignment_id);
    for (const keeper of keepers) {
        const previous = previousById.get(keeper.assignment_id);
        if (previous.support_assignment_id) keeper.x += deltaXById.get(previous.support_assignment_id) || 0;
    }
    for (const keeper of [...keepers].sort((a, b) => (b.y + b.height) - (a.y + a.height))) {
        const previous = previousById.get(keeper.assignment_id);
        if (keeper.vy < 0) continue;
        const support = keepers.filter(other =>
            other.assignment_id !== keeper.assignment_id && horizontalOverlap(keeper, other, 5) &&
            previous.y + keeper.height <= other.y + 7 && keeper.y + keeper.height >= other.y - 2
        ).sort((a, b) => a.y - b.y)[0];
        if (support) {
            keeper.y = support.y - keeper.height;
            keeper.vy = 0;
            keeper.grounded = true;
            keeper.support_assignment_id = support.assignment_id;
        }
    }
    for (let pass = 0; pass < 3; pass += 1) {
        for (let i = 0; i < keepers.length; i += 1) {
            for (let j = i + 1; j < keepers.length; j += 1) {
                const left = keepers[i];
                const right = keepers[j];
                if (!overlaps(left, right)) continue;
                const overlapX = Math.min(left.x + left.width - right.x, right.x + right.width - left.x);
                const overlapY = Math.min(left.y + left.height - right.y, right.y + right.height - left.y);
                if (overlapY <= overlapX) {
                    const upper = left.y <= right.y ? left : right;
                    const lower = upper === left ? right : left;
                    upper.y = lower.y - upper.height;
                    upper.vy = 0;
                    upper.grounded = true;
                    upper.support_assignment_id = lower.assignment_id;
                } else {
                    const leftFirst = left.x < right.x || (left.x === right.x && left.assignment_id < right.assignment_id);
                    const mover = leftFirst ? left : right;
                    const direction = leftFirst ? -1 : 1;
                    const moved = boundedHorizontalMove(stage, state, mover, direction * overlapX, solidsFor);
                    if (Math.abs(moved) + 0.001 < overlapX) {
                        const other = mover === left ? right : left;
                        boundedHorizontalMove(stage, state, other, -direction * (overlapX - Math.abs(moved)), solidsFor);
                    }
                    left.vx = 0;
                    right.vx = 0;
                }
            }
        }
    }
}

function lineBlocked(stage, state, from, to) {
    const minX = Math.min(from.x, to.x), maxX = Math.max(from.x, to.x);
    const minY = Math.min(from.y, to.y), maxY = Math.max(from.y, to.y);
    return [...stage.walls, ...stage.gates.filter(gate => !gateIsOpen(state, gate))].some(blocker =>
        blocker.x < maxX && blocker.x + blocker.width > minX &&
        blocker.y < maxY && blocker.y + blocker.height > minY
    );
}

function eligiblePassRecipient(stage, state, assignmentId) {
    const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(assignmentId));
    if (!bearer || Number(state.flame.bearer_assignment_id) !== Number(assignmentId)) return null;
    const origin = keeperCenter(bearer);
    return state.keepers.filter(keeper =>
        keeper.assignment_id !== bearer.assignment_id && !keeper.exited &&
        keeper.disconnected_at_ms === null && keeper.respawning_until_ms === null
    ).map(keeper => {
        const target = keeperCenter(keeper);
        return { keeper, distance: Math.hypot(target.x - origin.x, target.y - origin.y), blocked: lineBlocked(stage, state, origin, target) };
    }).filter(candidate => candidate.distance <= PASS_RANGE && !candidate.blocked)
        .sort((a, b) => (a.distance - b.distance) || (a.keeper.slot_number - b.keeper.slot_number))[0]?.keeper || null;
}

function passFlame(stage, state, assignmentId) {
    const next = cloneState(state);
    const recipient = eligiblePassRecipient(stage, next, assignmentId);
    if (!recipient) return { accepted: false, reason: 'no-nearby-teammate', state };
    next.flame.bearer_assignment_id = recipient.assignment_id;
    next.message = `🔥 K${recipient.slot_number} now carries the Flame!`;
    return { accepted: true, reason: 'flame-passed', recipient_assignment_id: recipient.assignment_id, state: next };
}

function respawnKeeper(state, keeper, nowMs, events) {
    const wasBearer = Number(state.flame.bearer_assignment_id) === Number(keeper.assignment_id);
    keeper.x = keeper.spawn_x; keeper.y = keeper.spawn_y; keeper.vx = 0; keeper.vy = 0;
    keeper.grounded = true; keeper.support_assignment_id = null;
    keeper.respawning_until_ms = nowMs + RESPAWN_DELAY_MS;
    state.retry_count += 1;
    if (wasBearer) {
        state.flame.bearer_assignment_id = null;
        state.flame.x = state.flame.origin_x;
        state.flame.y = state.flame.origin_y;
    }
    state.message = wasBearer ? 'The Flame returned safely. Try again together.' : `K${keeper.slot_number} is returning to the checkpoint.`;
    events.push({ type: 'fall', assignment_id: keeper.assignment_id, bearer: wasBearer });
}

function automaticInteractions(stage, state, nowMs, events) {
    updatePressureState(stage, state);
    for (const item of stage.switches) {
        if (!state.latched_switches[item.id] && state.keepers.some(keeper => !keeper.exited && overlaps(keeper, item))) {
            state.latched_switches[item.id] = true;
            state.message = 'Route latched open! Reunite with your team.';
            events.push({ type: 'switch-latched', switch_id: item.id });
        }
    }
    if (state.flame.bearer_assignment_id === null) {
        const flameBody = { x: state.flame.x - 14, y: state.flame.y - 14, width: 28, height: 28 };
        const picker = state.keepers.filter(keeper => !keeper.exited && keeper.disconnected_at_ms === null && keeper.respawning_until_ms === null && overlaps(keeper, flameBody))
            .sort((a, b) => a.slot_number - b.slot_number)[0];
        if (picker) {
            state.flame.bearer_assignment_id = picker.assignment_id;
            state.message = `🔥 K${picker.slot_number} has the Flame!`;
            events.push({ type: 'flame-picked-up', assignment_id: picker.assignment_id });
        }
    }
    const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(state.flame.bearer_assignment_id));
    if (bearer) {
        state.flame.x = bearer.x + (bearer.width / 2);
        state.flame.y = bearer.y - 18;
        if (!state.beacon_lit && overlaps(bearer, stage.beacon)) {
            state.beacon_lit = true;
            state.exit_open = true;
            state.flame.checkpoint_x = stage.beacon.x;
            state.flame.checkpoint_y = stage.beacon.y;
            state.message = 'Beacon lit! Everyone to the Exit!';
            events.push({ type: 'beacon-lit', assignment_id: bearer.assignment_id });
        }
    }
    if (state.exit_open) {
        for (const keeper of state.keepers) {
            if (!keeper.exited && keeper.respawning_until_ms === null && overlaps(keeper, stage.exit)) {
                keeper.exited = true; keeper.vx = 0; keeper.vy = 0;
                events.push({ type: 'keeper-exited', assignment_id: keeper.assignment_id });
            }
        }
    }
    const required = state.keepers.filter(keeper => keeper.required_for_exit);
    if (!state.completed && state.beacon_lit && required.length > 0 && required.every(keeper => keeper.exited)) {
        state.completed = true;
        state.completed_at_ms = nowMs;
        state.message = 'Stage cleared — nobody was left behind!';
        events.push({ type: 'stage-completed' });
    }
}

function simulateStep(stage, sourceState, stepMs, nowMs) {
    const state = cloneState(sourceState);
    const events = [];
    const dt = Number(stepMs) / 1000;
    const previousById = new Map(state.keepers.map(keeper => [keeper.assignment_id, { ...keeper }]));
    const deltaXById = new Map();
    const horizontalDeltas = new Map();
    updatePressureState(stage, state);
    for (const keeper of state.keepers) {
        if (keeper.exited || keeper.disconnected_at_ms !== null) {
            keeper.vx = 0; keeper.vy = 0; deltaXById.set(keeper.assignment_id, 0); continue;
        }
        if (keeper.respawning_until_ms !== null) {
            if (nowMs < keeper.respawning_until_ms) { deltaXById.set(keeper.assignment_id, 0); continue; }
            keeper.respawning_until_ms = null;
        }
        const input = state.inputs[String(keeper.assignment_id)] || {};
        keeper.vx = input.left === input.right ? 0 : input.left ? -RUN_SPEED : RUN_SPEED;
        if (input.jump_buffered) {
            if (keeper.grounded) {
                keeper.vy = -JUMP_IMPULSE; keeper.grounded = false; keeper.support_assignment_id = null;
                events.push({ type: 'jump', assignment_id: keeper.assignment_id });
            }
            input.jump_buffered = false;
        }
        horizontalDeltas.set(keeper.assignment_id, keeper.vx * dt);
    }
    for (const keeper of [...state.keepers].sort((left, right) => left.assignment_id - right.assignment_id)) {
        if (keeper.exited || keeper.disconnected_at_ms !== null || keeper.respawning_until_ms !== null) continue;
        const moved = boundedHorizontalMove(stage, state, keeper, horizontalDeltas.get(keeper.assignment_id) || 0,
            item => staticSolids(stage, state, item));
        deltaXById.set(keeper.assignment_id, moved);
    }
    for (const keeper of state.keepers) {
        if (keeper.exited || keeper.disconnected_at_ms !== null || keeper.respawning_until_ms !== null) continue;
        const previousY = keeper.y;
        keeper.vy = Math.min(MAX_FALL_SPEED, keeper.vy + (GRAVITY * dt));
        keeper.y += keeper.vy * dt;
        resolveVertical(keeper, previousY, staticSolids(stage, state, keeper));
    }
    resolveKeeperBodies(stage, state, previousById, deltaXById, item => staticSolids(stage, state, item));
    for (const keeper of state.keepers) {
        if (keeper.exited || keeper.respawning_until_ms !== null) continue;
        if (keeper.y > stage.world.height + 100 || stage.hazards.some(hazard => overlaps(keeper, hazard))) {
            respawnKeeper(state, keeper, nowMs, events);
        } else if (keeper.grounded) {
            keeper.safe_x = keeper.x; keeper.safe_y = keeper.y;
        }
    }
    automaticInteractions(stage, state, nowMs, events);
    return { state, events };
}

function setInput(state, assignmentId, control, pressed) {
    const next = cloneState(state);
    const keeper = next.keepers.find(item => item.assignment_id === Number(assignmentId));
    if (!keeper || keeper.exited || keeper.disconnected_at_ms !== null) return { accepted: false, reason: keeper ? 'keeper-frozen' : 'keeper-not-found', state };
    if (!['left', 'right', 'jump'].includes(control) || typeof pressed !== 'boolean') return { accepted: false, reason: 'invalid-input', state };
    const key = String(Number(assignmentId));
    next.inputs[key] ||= { left: false, right: false, jump_buffered: false };
    if (control === 'jump') next.inputs[key].jump_buffered = pressed;
    else next.inputs[key][control] = pressed;
    return { accepted: true, reason: 'input-accepted', state: next };
}

function expireDisconnects(state, nowMs, graceMs) {
    const next = cloneState(state);
    let changed = false;
    for (const keeper of next.keepers) {
        if (keeper.disconnected_at_ms !== null && !keeper.disconnected_expired && nowMs - Number(keeper.disconnected_at_ms) >= graceMs) {
            keeper.disconnected_expired = true;
            keeper.required_for_exit = false;
            keeper.vx = 0; keeper.vy = 0;
            if (Number(next.flame.bearer_assignment_id) === Number(keeper.assignment_id)) {
                next.flame.bearer_assignment_id = null;
                next.flame.x = next.flame.origin_x;
                next.flame.y = next.flame.origin_y;
            }
            changed = true;
        }
    }
    return { state: next, changed };
}

function normalizeSharedTeams(stage, teamAssignments) {
    const byCampfire = new Map((Array.isArray(teamAssignments) ? teamAssignments : []).map(team => [Number(team.campfire_id), team]));
    return (stage && Array.isArray(stage.teams) ? stage.teams : []).map(team => {
        const supplied = byCampfire.get(Number(team.campfire_id)) || {};
        const assignments = (Array.isArray(supplied.assignments) ? supplied.assignments : []).map(assignment => ({
            assignment_id: Number(assignment.id || assignment.assignment_id),
            youth_id: Number(assignment.youth_id),
            slot_number: Number(assignment.slot_number),
            name: String(assignment.name || '').trim() || `Keeper ${Number(assignment.slot_number)}`,
            initials: String(assignment.initials || '').trim() || '?',
            profile_picture: assignment.profile_picture || null
        })).filter(assignment => Number.isSafeInteger(assignment.assignment_id) && assignment.assignment_id > 0 &&
            Number.isSafeInteger(assignment.youth_id) && assignment.youth_id > 0 &&
            Number.isSafeInteger(assignment.slot_number) && assignment.slot_number >= 1 && assignment.slot_number <= 5)
            .sort((left, right) => left.slot_number - right.slot_number);
        if (assignments.length < 3 || assignments.length > 5) throw new Error('Each shared-world Campfire requires 3–5 valid assignments.');
        return { ...team, assignments };
    });
}

function createSharedInitialState(stage, teamAssignments) {
    if (!stage || !stage.shared_world) throw new Error('A shared Carry the Flame stage blueprint is required.');
    const teams = normalizeSharedTeams(stage, teamAssignments);
    const keepers = [];
    const identities = {};
    const inputs = {};
    const objectives = [];
    const flames = [];
    if (stage.mode === 'shared-unity') {
        objectives.push({
            objective_id: `stage-${stage.number}-shared`, campfire_id: null, name: 'Shared Beacon',
            theme: stage.golden_unity_theme, beacon: { ...stage.shared_beacon }, beacon_lit: false,
            completed: false, helper_unlocked: true, completed_at_ms: null,
            completion_elapsed_ms: null, retry_count: 0,
            required_flames: Number(stage.cooperation.requiredFlames), delivered_flames: 0
        });
        for (const definition of stage.flameDefinitions) {
            flames.push({
                flame_id: definition.id, mechanic: definition.mechanic, campfire_id: definition.campfire_id ?? null,
                owner_campfire_id: definition.campfire_id ?? null,
                required_helper_campfire_id: definition.required_helper_campfire_id ?? null,
                bearer_assignment_id: null, delivered: false,
                x: definition.x, y: definition.y,
                origin_x: definition.x, origin_y: definition.y,
                checkpoint_x: definition.x, checkpoint_y: definition.y
            });
        }
    }
    for (const team of teams) {
        if (stage.mode !== 'shared-unity') {
            objectives.push({
                objective_id: `campfire-${team.campfire_id}`, campfire_id: team.campfire_id,
                name: team.name, theme: team.theme, beacon: { ...team.beacon }, beacon_lit: false,
                completed: false, helper_unlocked: false, completed_at_ms: null,
                completion_elapsed_ms: null, retry_count: 0, required_flames: 1, delivered_flames: 0
            });
            flames.push({
                flame_id: `campfire-${team.campfire_id}-flame`, campfire_id: team.campfire_id,
                bearer_assignment_id: null, delivered: false,
                x: team.flameSpawn.x, y: team.flameSpawn.y,
                origin_x: team.flameSpawn.x, origin_y: team.flameSpawn.y,
                checkpoint_x: team.flameCheckpoint.x, checkpoint_y: team.flameCheckpoint.y
            });
        }
        team.assignments.forEach((assignment, index) => {
            const spawn = team.spawns[index];
            keepers.push({
                assignment_id: assignment.assignment_id,
                youth_id: assignment.youth_id,
                slot_number: assignment.slot_number,
                campfire_id: team.campfire_id,
                roles: (team.role_assignments?.[String(assignment.assignment_id)] || []).slice(),
                anchor_active: false,
                x: spawn.x,
                y: spawn.y,
                vx: 0,
                vy: 0,
                width: PLAYER_WIDTH,
                height: PLAYER_HEIGHT,
                grounded: true,
                support_assignment_id: null,
                spawn_x: spawn.x,
                spawn_y: spawn.y,
                safe_x: spawn.x,
                safe_y: spawn.y,
                disconnected_at_ms: null,
                disconnected_expired: false,
                respawning_until_ms: null,
                required_for_exit: true
            });
            identities[String(assignment.assignment_id)] = {
                assignment_id: assignment.assignment_id,
                youth_id: assignment.youth_id,
                campfire_id: team.campfire_id,
                keeper_number: assignment.slot_number,
                name: assignment.name,
                initials: assignment.initials,
                profile_picture: assignment.profile_picture,
                theme: team.theme
            };
            inputs[String(assignment.assignment_id)] = { left: false, right: false, jump_buffered: false };
        });
    }
    return {
        version: 5,
        shared_world: true,
        stage_number: Number(stage.number),
        mode: stage.mode,
        keepers,
        identities,
        flames,
        objectives,
        inputs,
        plates: {},
        latched_switches: {},
        assist_contexts: {},
        handoff_contexts: {},
        revealed_campfires: {},
        dependency_help: {},
        retry_count: 0,
        completed: false,
        completed_at_ms: null,
        message: stage.formation?.encouragement || 'Carry the Flame together.'
    };
}

function upgradeSharedState(stage, sourceState) {
    const state = cloneState(sourceState);
    state.version = 5;
    state.revealed_campfires ||= {};
    state.dependency_help ||= {};
    for (const keeper of state.keepers || []) {
        const team = stage.teams.find(item => Number(item.campfire_id) === Number(keeper.campfire_id));
        const teamKeepers = (state.keepers || []).filter(item => Number(item.campfire_id) === Number(keeper.campfire_id))
            .sort((left, right) => left.slot_number - right.slot_number);
        const spawn = team?.spawns?.[teamKeepers.findIndex(item => Number(item.assignment_id) === Number(keeper.assignment_id))];
        keeper.roles = (team?.role_assignments?.[String(keeper.assignment_id)] || keeper.roles || []).slice();
        keeper.anchor_active = Boolean(keeper.anchor_active && keeper.roles.includes('anchor'));
        keeper.spawn_x = Number.isFinite(keeper.spawn_x) ? keeper.spawn_x : Number(spawn?.x ?? keeper.safe_x ?? keeper.x);
        keeper.spawn_y = Number.isFinite(keeper.spawn_y) ? keeper.spawn_y : Number(spawn?.y ?? keeper.safe_y ?? keeper.y);
    }
    for (const flame of state.flames || []) {
        const definition = (stage.flameDefinitions || []).find(item => item.id === flame.flame_id);
        const teamSpawn = stage.teams.find(item => Number(item.campfire_id) === Number(flame.campfire_id))?.flameSpawn;
        flame.origin_x = Number.isFinite(flame.origin_x) ? flame.origin_x : Number(definition?.x ?? teamSpawn?.x ?? flame.checkpoint_x ?? flame.x);
        flame.origin_y = Number.isFinite(flame.origin_y) ? flame.origin_y : Number(definition?.y ?? teamSpawn?.y ?? flame.checkpoint_y ?? flame.y);
        flame.required_helper_campfire_id ??= definition?.required_helper_campfire_id ?? null;
        flame.owner_campfire_id ??= definition?.campfire_id ?? flame.campfire_id ?? null;
    }
    return state;
}

function sharedObjective(state, campfireId) {
    if (state.mode === 'shared-unity' || campfireId === null || campfireId === undefined) return state.objectives[0] || null;
    return state.objectives.find(objective => Number(objective.campfire_id) === Number(campfireId)) || null;
}

function sharedFlame(state, campfireId) {
    return state.flames.find(flame => Number(flame.campfire_id) === Number(campfireId)) || null;
}

function sharedFlameById(state, flameId) {
    return state.flames.find(flame => flame.flame_id === flameId) || null;
}

function keeperCanHelp(state, keeper, targetCampfireId) {
    if (state.mode === 'shared-unity' || targetCampfireId === null || targetCampfireId === undefined) return true;
    if (Number(keeper.campfire_id) === Number(targetCampfireId)) return true;
    return Boolean(sharedObjective(state, keeper.campfire_id)?.completed && !sharedObjective(state, targetCampfireId)?.completed);
}

function applyRoleAction(stage, state, assignmentId, action) {
    const next = cloneState(state);
    const keeper = next.keepers.find(item => Number(item.assignment_id) === Number(assignmentId));
    if (!keeper || keeper.disconnected_at_ms !== null || keeper.respawning_until_ms !== null) {
        return { accepted: false, reason: 'keeper-unavailable', state };
    }
    if (action === 'anchor') {
        if (!keeperHasRole(keeper, 'anchor')) return { accepted: false, reason: 'role-required-anchor', state };
        keeper.anchor_active = !keeper.anchor_active;
        next.message = keeper.anchor_active ? 'Anchor braced — stable support is active.' : 'Anchor released.';
        return { accepted: true, reason: keeper.anchor_active ? 'anchor-braced' : 'anchor-released', state: next };
    }
    if (action === 'reveal') {
        if (!keeperHasRole(keeper, 'pathfinder')) return { accepted: false, reason: 'role-required-pathfinder', state };
        next.revealed_campfires[String(keeper.campfire_id)] = true;
        const dependency = (stage.dependency_cycle || []).find(link => Number(link.from_campfire_id) === Number(keeper.campfire_id));
        if (dependency) next.dependency_help[String(dependency.helps_campfire_id)] = Number(keeper.campfire_id);
        next.message = dependency
            ? `Pathfinder signal sent to Campfire ${dependency.helps_campfire_id}.`
            : 'Pathfinder revealed the safe route.';
        return { accepted: true, reason: 'route-revealed', state: next };
    }
    if (action === 'operate') {
        if (!keeperHasRole(keeper, 'gatekeeper')) return { accepted: false, reason: 'role-required-gatekeeper', state };
        const nearby = (stage.switches || []).filter(item => Math.hypot(
            (item.x + item.width / 2) - (keeper.x + keeper.width / 2),
            (item.y + item.height / 2) - (keeper.y + keeper.height / 2)
        ) <= 130).sort((left, right) => String(left.id).localeCompare(String(right.id)))[0];
        if (!nearby) return { accepted: false, reason: 'mechanism-out-of-range', state };
        const revealCampfire = nearby.campfire_id ?? keeper.campfire_id;
        if (nearby.requires_reveal && !next.revealed_campfires[String(revealCampfire)] && !next.dependency_help[String(revealCampfire)]) {
            return { accepted: false, reason: 'pathfinder-reveal-required', state };
        }
        next.latched_switches[nearby.id] = true;
        next.message = 'Gatekeeper operated the revealed mechanism.';
        return { accepted: true, reason: 'mechanism-operated', state: next };
    }
    if (action === 'relay') {
        if (!keeperHasRole(keeper, 'relay')) return { accepted: false, reason: 'role-required-relay', state };
        return passSharedFlame(stage, next, assignmentId);
    }
    return { accepted: false, reason: 'unknown-role-action', state };
}

function sharedStaticSolids(stage, state, keeper) {
    const ownObjective = sharedObjective(state, keeper.campfire_id);
    return [
        ...stage.platforms.filter(platform => !platform.controlledBy || state.plates[platform.controlledBy] || state.latched_switches[platform.latchId]),
        ...stage.walls,
        ...(state.mode === 'shared-unity' || ownObjective?.completed ? [] : stage.boundaries),
        ...(stage.gates || []).filter(gate => !(state.plates[gate.plateId] || state.latched_switches[gate.latchId])),
        ...(() => {
            const flame = carriedSharedFlame(state, keeper.assignment_id);
            if (!flame) return [];
            return (stage.flameBarriers || []).filter(barrier =>
                !Array.isArray(barrier.flameIds) || barrier.flameIds.includes(flame.flame_id));
        })()
    ];
}

function carriedSharedFlame(state, assignmentId) {
    return state.flames.find(flame => Number(flame.bearer_assignment_id) === Number(assignmentId)) || null;
}

function eligibleSharedPassRecipient(stage, state, assignmentId) {
    const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(assignmentId));
    const flame = carriedSharedFlame(state, assignmentId);
    if (!bearer || !flame) return null;
    const origin = keeperCenter(bearer);
    return state.keepers.filter(keeper => keeper.assignment_id !== bearer.assignment_id &&
        keeper.disconnected_at_ms === null && keeper.respawning_until_ms === null &&
        !carriedSharedFlame(state, keeper.assignment_id) &&
        (Number(keeper.campfire_id) === Number(bearer.campfire_id) || keeperHasRole(bearer, 'relay') || keeperHasRole(keeper, 'relay')) &&
        keeperCanHelp(state, keeper, flame.campfire_id))
        .map(keeper => {
            const target = keeperCenter(keeper);
            return { keeper, distance: Math.hypot(target.x - origin.x, target.y - origin.y), blocked: lineBlocked(stage, state, origin, target) };
        })
        .filter(candidate => candidate.distance <= PASS_RANGE && !candidate.blocked)
        .sort((left, right) => (left.distance - right.distance) || (left.keeper.slot_number - right.keeper.slot_number))[0]?.keeper || null;
}

function passSharedFlame(stage, state, assignmentId, nowMs = Date.now()) {
    const next = cloneState(state);
    const flame = carriedSharedFlame(next, assignmentId);
    const recipient = eligibleSharedPassRecipient(stage, next, assignmentId);
    if (!flame || !recipient) return { accepted: false, reason: 'no-nearby-eligible-keeper', state };
    const from = next.keepers.find(keeper => Number(keeper.assignment_id) === Number(assignmentId));
    flame.bearer_assignment_id = recipient.assignment_id;
    next.message = `🔥 K${recipient.slot_number} now carries the Flame!`;
    const zone = `${Math.floor((from.x + from.width / 2) / 240)}:${Math.floor((from.y + from.height / 2) / 180)}`;
    const contextKey = `handoff:${flame.flame_id}:${from.assignment_id}:${recipient.assignment_id}:${zone}`;
    const previous = next.handoff_contexts[flame.flame_id] || null;
    const progressed = !previous || Math.hypot(from.x - previous.x, from.y - previous.y) >= 120;
    const cooledDown = !previous || Number(nowMs) - Number(previous.at_ms || 0) >= 5000;
    const meaningful = !next.assist_contexts[contextKey] && (progressed || cooledDown);
    next.handoff_contexts[flame.flame_id] = { x: from.x, y: from.y, at_ms: Number(nowMs), assignment_id: recipient.assignment_id };
    if (meaningful) next.assist_contexts[contextKey] = Number(nowMs);
    return {
        accepted: true,
        reason: 'flame-passed',
        recipient_assignment_id: recipient.assignment_id,
        event: meaningful ? {
            type: 'flame_handoff',
            assignment_id: Number(assignmentId),
            target_assignment_id: recipient.assignment_id,
            campfire_id: from.campfire_id,
            target_campfire_id: flame.campfire_id,
            cross_campfire: Number(from.campfire_id) !== Number(flame.campfire_id) ||
                Number(from.campfire_id) !== Number(recipient.campfire_id),
            flame_id: flame.flame_id,
            context_key: contextKey
        } : null,
        state: next
    };
}

function respawnSharedKeeper(state, keeper, nowMs, events) {
    const flame = carriedSharedFlame(state, keeper.assignment_id);
    keeper.x = keeper.spawn_x;
    keeper.y = keeper.spawn_y;
    keeper.vx = 0;
    keeper.vy = 0;
    keeper.grounded = true;
    keeper.support_assignment_id = null;
    keeper.respawning_until_ms = nowMs + RESPAWN_DELAY_MS;
    state.retry_count += 1;
    const objective = sharedObjective(state, keeper.campfire_id);
    if (objective) objective.retry_count += 1;
    if (flame) {
        flame.bearer_assignment_id = null;
        flame.x = flame.origin_x;
        flame.y = flame.origin_y;
    }
    events.push({ type: 'fall', assignment_id: keeper.assignment_id, campfire_id: keeper.campfire_id, bearer: Boolean(flame) });
}

function updateSharedMechanics(stage, state, nowMs, events) {
    for (const plate of (stage.plates || [])) {
        const standing = state.keepers.filter(keeper =>
            keeper.disconnected_at_ms === null && keeper.respawning_until_ms === null &&
            keeperCanHelp(state, keeper, plate.campfire_id) &&
            keeper.x + (keeper.width / 2) >= plate.x &&
            keeper.x + (keeper.width / 2) <= plate.x + plate.width &&
            Math.abs((keeper.y + keeper.height) - (plate.y + plate.height)) <= 8
        );
        const requiredRolePresent = !plate.required_role || standing.some(keeper => keeperHasRole(keeper, plate.required_role));
        const active = requiredRolePresent && standing.length >= Number(plate.requiredKeepers || 1);
        const wasActive = Boolean(state.plates[plate.id]);
        state.plates[plate.id] = active;
        if (active && !wasActive) {
            for (const keeper of standing) {
                const linkedBridge = (stage.platforms || []).some(platform => platform.controlledBy === plate.id);
                const type = linkedBridge ? 'bridge_assist' : 'plate_assist';
                const contextKey = `${type}:${plate.id}:${keeper.assignment_id}`;
                if (state.assist_contexts[contextKey]) continue;
                state.assist_contexts[contextKey] = nowMs;
                events.push({
                    type, assignment_id: keeper.assignment_id, campfire_id: keeper.campfire_id,
                    target_campfire_id: plate.campfire_id ?? null, context_key: contextKey,
                    cross_campfire: plate.campfire_id != null && Number(keeper.campfire_id) !== Number(plate.campfire_id)
                });
                if (linkedBridge) {
                    const platformContext = `platform_assist:${plate.id}:${keeper.assignment_id}`;
                    if (!state.assist_contexts[platformContext]) {
                        state.assist_contexts[platformContext] = nowMs;
                        events.push({
                            type: 'platform_assist', assignment_id: keeper.assignment_id,
                            campfire_id: keeper.campfire_id, target_campfire_id: plate.campfire_id ?? null,
                            context_key: platformContext,
                            cross_campfire: plate.campfire_id != null && Number(keeper.campfire_id) !== Number(plate.campfire_id)
                        });
                    }
                }
            }
        }
    }
    for (const item of (stage.switches || [])) {
        if (state.latched_switches[item.id]) continue;
        const opener = state.keepers.find(keeper => keeper.disconnected_at_ms === null &&
            keeper.respawning_until_ms === null && keeperCanHelp(state, keeper, item.campfire_id) &&
            (!item.required_role || keeperHasRole(keeper, item.required_role)) &&
            (!item.requires_reveal || state.revealed_campfires[String(item.campfire_id ?? keeper.campfire_id)] || state.dependency_help[String(item.campfire_id ?? keeper.campfire_id)]) &&
            overlaps(keeper, item));
        if (!opener) continue;
        state.latched_switches[item.id] = true;
        state.message = 'The path is open. Reunite and carry the Flame onward.';
        const type = item.latchesPlatformId ? 'bridge_assist' : 'path_opener';
        events.push({
            type, assignment_id: opener.assignment_id, campfire_id: opener.campfire_id,
            target_campfire_id: item.campfire_id ?? null, context_key: `${type}:${item.id}`,
            cross_campfire: item.campfire_id != null && Number(opener.campfire_id) !== Number(item.campfire_id)
        });
        if (item.latchesGateId) {
            events.push({
                type: 'gate_assist', assignment_id: opener.assignment_id, campfire_id: opener.campfire_id,
                target_campfire_id: item.campfire_id ?? null, context_key: `gate:${item.latchesGateId}`,
                cross_campfire: item.campfire_id != null && Number(opener.campfire_id) !== Number(item.campfire_id)
            });
        }
    }
}

function sharedFlameRequirementsMet(stage, state, flame) {
    if (!flame || state.mode !== 'shared-unity') return true;
    const latches = stage.switches || [];
    const gateReady = latches.filter(item => item.latchesGateId).every(item => state.latched_switches[item.id]);
    const bridgeReady = latches.filter(item => item.latchesPlatformId).every(item => state.latched_switches[item.id]);
    const handedOff = Boolean(state.handoff_contexts[flame.flame_id]);
    const dependencyMet = !flame.required_helper_campfire_id ||
        Number(state.dependency_help[String(flame.campfire_id)]) === Number(flame.required_helper_campfire_id);
    if (flame.mechanic === 'gate') return gateReady && dependencyMet;
    if (flame.mechanic === 'bridge') return bridgeReady && dependencyMet;
    if (flame.mechanic === 'handoff') return handedOff && dependencyMet;
    if (flame.mechanic === 'combined') return gateReady && bridgeReady && handedOff && dependencyMet;
    return dependencyMet;
}

function sharedAutomaticInteractions(stage, state, nowMs, events) {
    updateSharedMechanics(stage, state, nowMs, events);
    for (const flame of state.flames) {
        const objective = sharedObjective(state, flame.campfire_id);
        if (!objective || flame.delivered || (state.mode !== 'shared-unity' && objective.completed)) continue;
        if (flame.bearer_assignment_id === null) {
            const body = { x: flame.x - 14, y: flame.y - 14, width: 28, height: 28 };
            const picker = state.keepers.filter(keeper => keeper.disconnected_at_ms === null &&
                keeper.respawning_until_ms === null && !carriedSharedFlame(state, keeper.assignment_id) &&
                keeperCanHelp(state, keeper, flame.campfire_id) && overlaps(keeper, body))
                .sort((left, right) => Number(keeperHasRole(right, 'flame-bearer')) - Number(keeperHasRole(left, 'flame-bearer')) || left.slot_number - right.slot_number)[0];
            if (picker) {
                flame.bearer_assignment_id = picker.assignment_id;
                events.push({
                    type: 'flame_pickup',
                    assignment_id: picker.assignment_id,
                    campfire_id: picker.campfire_id,
                    target_campfire_id: flame.campfire_id,
                    cross_campfire: flame.campfire_id != null && Number(picker.campfire_id) !== Number(flame.campfire_id),
                    flame_id: flame.flame_id,
                    context_key: `pickup:${flame.flame_id}:${picker.assignment_id}`
                });
                if (flame.campfire_id != null && Number(picker.campfire_id) !== Number(flame.campfire_id)) {
                    const rescueContext = `rescue:${flame.flame_id}:${picker.assignment_id}`;
                    if (!state.assist_contexts[rescueContext]) {
                        state.assist_contexts[rescueContext] = nowMs;
                        events.push({
                            type: 'rescue_assist', assignment_id: picker.assignment_id,
                            campfire_id: picker.campfire_id, target_campfire_id: flame.campfire_id,
                            cross_campfire: true, flame_id: flame.flame_id, context_key: rescueContext
                        });
                    }
                }
            }
        }
        const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(flame.bearer_assignment_id));
        if (!bearer) continue;
        flame.x = bearer.x + bearer.width / 2;
        flame.y = bearer.y - 18;
        if (overlaps(bearer, objective.beacon) && !sharedFlameRequirementsMet(stage, state, flame)) {
            state.message = flame.mechanic === 'handoff' || flame.mechanic === 'combined'
                ? 'Pass this Flame forward before it can be delivered.'
                : 'Open and latch the teamwork path before delivering this Flame.';
        } else if (overlaps(bearer, objective.beacon)) {
            flame.delivered = true;
            flame.bearer_assignment_id = null;
            flame.x = objective.beacon.x + objective.beacon.width / 2;
            flame.y = objective.beacon.y;
            flame.checkpoint_x = objective.beacon.x;
            flame.checkpoint_y = objective.beacon.y;
            objective.delivered_flames = Number(objective.delivered_flames || 0) + 1;
            events.push({
                type: 'beacon_delivery',
                assignment_id: bearer.assignment_id,
                campfire_id: bearer.campfire_id,
                target_campfire_id: objective.campfire_id,
                cross_campfire: objective.campfire_id != null && Number(bearer.campfire_id) !== Number(objective.campfire_id),
                flame_id: flame.flame_id,
                context_key: `delivery:${flame.flame_id}`
            });
            if (objective.delivered_flames >= Number(objective.required_flames || 1)) {
                objective.beacon_lit = true;
                objective.completed = true;
                objective.helper_unlocked = true;
                objective.completed_at_ms = nowMs;
                if (state.mode === 'shared-unity') {
                    state.message = `ALL ${objective.required_flames} FLAMES DELIVERED! Together, we carried the Flame.`;
                } else {
                    events.push({ type: 'campfire_completed', campfire_id: objective.campfire_id, assignment_id: bearer.assignment_id });
                    state.message = `${objective.name} HAS LIT THEIR FLAME! Their path is now open to help others.`;
                }
            } else {
                state.message = `FLAMES DELIVERED ${objective.delivered_flames} / ${objective.required_flames}`;
            }
        }
    }
    if (!state.completed && state.objectives.length > 0 && state.objectives.every(objective => objective.completed)) {
        state.completed = true;
        state.completed_at_ms = nowMs;
        state.message = state.mode === 'shared-unity'
            ? 'MISSION STAGE COMPLETE — Together, we carried the Flame.'
            : 'ALL CAMPFIRES HAVE LIT THEIR FLAMES — Together, we carried the Flame.';
        events.push({ type: 'stage_completed' });
    }
}

function simulateSharedStep(stage, sourceState, stepMs, nowMs) {
    const state = cloneState(sourceState);
    const events = [];
    const dt = Number(stepMs) / 1000;
    const previousById = new Map(state.keepers.map(keeper => [keeper.assignment_id, { ...keeper }]));
    const deltaXById = new Map();
    const horizontalDeltas = new Map();
    for (const keeper of state.keepers) {
        if (keeper.disconnected_at_ms !== null) {
            keeper.vx = 0;
            keeper.vy = 0;
            deltaXById.set(keeper.assignment_id, 0);
            continue;
        }
        if (keeper.respawning_until_ms !== null) {
            if (nowMs < keeper.respawning_until_ms) {
                deltaXById.set(keeper.assignment_id, 0);
                continue;
            }
            keeper.respawning_until_ms = null;
        }
        const input = state.inputs[String(keeper.assignment_id)] || {};
        keeper.vx = input.left === input.right ? 0 : input.left ? -RUN_SPEED : RUN_SPEED;
        if (input.jump_buffered) {
            if (keeper.grounded) {
                keeper.vy = -JUMP_IMPULSE;
                keeper.grounded = false;
                keeper.support_assignment_id = null;
            }
            input.jump_buffered = false;
        }
        horizontalDeltas.set(keeper.assignment_id, keeper.vx * dt);
    }
    for (const keeper of [...state.keepers].sort((left, right) => left.assignment_id - right.assignment_id)) {
        if (keeper.disconnected_at_ms !== null || keeper.respawning_until_ms !== null) continue;
        const moved = boundedHorizontalMove(stage, state, keeper, horizontalDeltas.get(keeper.assignment_id) || 0,
            item => sharedStaticSolids(stage, state, item));
        deltaXById.set(keeper.assignment_id, moved);
    }
    for (const keeper of state.keepers) {
        if (keeper.disconnected_at_ms !== null || keeper.respawning_until_ms !== null) continue;
        const previousY = keeper.y;
        keeper.vy = Math.min(MAX_FALL_SPEED, keeper.vy + GRAVITY * dt);
        keeper.y += keeper.vy * dt;
        resolveVertical(keeper, previousY, sharedStaticSolids(stage, state, keeper));
    }
    resolveKeeperBodies(stage, state, previousById, deltaXById, item => sharedStaticSolids(stage, state, item));
    for (const keeper of state.keepers) {
        const previousSupport = previousById.get(keeper.assignment_id)?.support_assignment_id;
        if (keeper.support_assignment_id && Number(previousSupport) !== Number(keeper.support_assignment_id)) {
            const support = state.keepers.find(item => Number(item.assignment_id) === Number(keeper.support_assignment_id));
            const contextKey = `stack:${support?.assignment_id}:${keeper.assignment_id}`;
            if (support && !state.assist_contexts[contextKey]) {
                state.assist_contexts[contextKey] = nowMs;
                events.push({
                    type: 'stack_assist',
                    assignment_id: support.assignment_id,
                    target_assignment_id: keeper.assignment_id,
                    campfire_id: support.campfire_id,
                    target_campfire_id: keeper.campfire_id,
                    cross_campfire: Number(support.campfire_id) !== Number(keeper.campfire_id),
                    context_key: contextKey
                });
            }
        }
        if (keeper.respawning_until_ms !== null) continue;
        if (keeper.y > stage.world.height + 100 || stage.hazards.some(hazard => overlaps(keeper, hazard))) {
            respawnSharedKeeper(state, keeper, nowMs, events);
        } else if (keeper.grounded) {
            keeper.safe_x = keeper.x;
            keeper.safe_y = keeper.y;
        }
    }
    sharedAutomaticInteractions(stage, state, nowMs, events);
    return { state, events };
}

function expireSharedDisconnects(state, nowMs, graceMs) {
    const next = cloneState(state);
    let changed = false;
    for (const keeper of next.keepers) {
        if (keeper.disconnected_at_ms !== null && !keeper.disconnected_expired && nowMs - Number(keeper.disconnected_at_ms) >= graceMs) {
            keeper.disconnected_expired = true;
            keeper.required_for_exit = false;
            keeper.vx = 0;
            keeper.vy = 0;
            const flame = carriedSharedFlame(next, keeper.assignment_id);
            if (flame) {
                flame.bearer_assignment_id = null;
                flame.x = flame.origin_x;
                flame.y = flame.origin_y;
            }
            changed = true;
        }
    }
    return { state: next, changed };
}

module.exports = Object.freeze({
    PLAYER_WIDTH, PLAYER_HEIGHT, RUN_SPEED, JUMP_IMPULSE, GRAVITY, MAX_FALL_SPEED,
    PASS_RANGE, RESPAWN_DELAY_MS, normalizeAssignments, createInitialState, cloneState,
    overlaps, gateIsOpen, updatePressureState, eligiblePassRecipient, passFlame,
    activePlatform, setInput, simulateStep, expireDisconnects,
    normalizeSharedTeams, createSharedInitialState, upgradeSharedState, sharedObjective, sharedFlame, sharedFlameById,
    keeperCanHelp, keeperHasRole, applyRoleAction, eligibleSharedPassRecipient, passSharedFlame,
    updateSharedMechanics, sharedFlameRequirementsMet, simulateSharedStep, expireSharedDisconnects
});
