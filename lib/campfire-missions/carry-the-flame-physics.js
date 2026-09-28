'use strict';

const PLAYER_WIDTH = 44;
const PLAYER_HEIGHT = 58;
const RUN_SPEED = 250;
const JUMP_IMPULSE = 650;
const GRAVITY = 1800;
const MAX_FALL_SPEED = 900;
const PASS_RANGE = 200;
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
            support_assignment_id: null, safe_x: spawn.x, safe_y: spawn.y,
            disconnected_at_ms: null, disconnected_expired: false,
            respawning_until_ms: null, exited: false, required_for_exit: true
        };
    });
    return {
        version: 2,
        keepers,
        flame: {
            bearer_assignment_id: null, x: stage.flameSpawn.x, y: stage.flameSpawn.y,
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
            keeper.x + keeper.width > plate.x && keeper.x < plate.x + plate.width &&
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

function resolveKeeperBodies(state, previousById, deltaXById) {
    const keepers = state.keepers.filter(keeper => !keeper.exited && keeper.respawning_until_ms === null);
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
    for (let pass = 0; pass < 2; pass += 1) {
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
                    const move = overlapX / 2;
                    if (left.x < right.x) { left.x -= move; right.x += move; }
                    else { left.x += move; right.x -= move; }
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
    keeper.x = keeper.safe_x; keeper.y = keeper.safe_y; keeper.vx = 0; keeper.vy = 0;
    keeper.grounded = true; keeper.support_assignment_id = null;
    keeper.respawning_until_ms = nowMs + RESPAWN_DELAY_MS;
    state.retry_count += 1;
    if (wasBearer) {
        state.flame.bearer_assignment_id = null;
        state.flame.x = state.flame.checkpoint_x;
        state.flame.y = state.flame.checkpoint_y;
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
        const previousX = keeper.x;
        keeper.x += keeper.vx * dt;
        keeper.x = Math.max(0, Math.min(stage.world.width - keeper.width, keeper.x));
        resolveHorizontal(keeper, previousX, staticSolids(stage, state, keeper));
        deltaXById.set(keeper.assignment_id, keeper.x - previousX);
        const previousY = keeper.y;
        keeper.vy = Math.min(MAX_FALL_SPEED, keeper.vy + (GRAVITY * dt));
        keeper.y += keeper.vy * dt;
        resolveVertical(keeper, previousY, staticSolids(stage, state, keeper));
    }
    resolveKeeperBodies(state, previousById, deltaXById);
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
                next.flame.x = next.flame.checkpoint_x;
                next.flame.y = next.flame.checkpoint_y;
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
                flame_id: definition.id, mechanic: definition.mechanic, campfire_id: null,
                bearer_assignment_id: null, delivered: false,
                x: definition.x, y: definition.y,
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
                x: spawn.x,
                y: spawn.y,
                vx: 0,
                vy: 0,
                width: PLAYER_WIDTH,
                height: PLAYER_HEIGHT,
                grounded: true,
                support_assignment_id: null,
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
        version: 4,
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
        retry_count: 0,
        completed: false,
        completed_at_ms: null,
        message: stage.formation?.encouragement || 'Carry the Flame together.'
    };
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
    keeper.x = keeper.safe_x;
    keeper.y = keeper.safe_y;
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
        flame.x = flame.checkpoint_x;
        flame.y = flame.checkpoint_y;
    }
    events.push({ type: 'fall', assignment_id: keeper.assignment_id, campfire_id: keeper.campfire_id, bearer: Boolean(flame) });
}

function updateSharedMechanics(stage, state, nowMs, events) {
    for (const plate of (stage.plates || [])) {
        const standing = state.keepers.filter(keeper =>
            keeper.disconnected_at_ms === null && keeper.respawning_until_ms === null &&
            keeperCanHelp(state, keeper, plate.campfire_id) &&
            keeper.x + keeper.width > plate.x && keeper.x < plate.x + plate.width &&
            Math.abs((keeper.y + keeper.height) - (plate.y + plate.height)) <= 8
        );
        const active = standing.length >= Number(plate.requiredKeepers || 1);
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
            keeper.respawning_until_ms === null && keeperCanHelp(state, keeper, item.campfire_id) && overlaps(keeper, item));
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
    if (flame.mechanic === 'gate') return gateReady;
    if (flame.mechanic === 'bridge') return bridgeReady;
    if (flame.mechanic === 'handoff') return handedOff;
    if (flame.mechanic === 'combined') return gateReady && bridgeReady && handedOff;
    return true;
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
                .sort((left, right) => left.slot_number - right.slot_number)[0];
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
        const previousX = keeper.x;
        keeper.x += keeper.vx * dt;
        keeper.x = Math.max(0, Math.min(stage.world.width - keeper.width, keeper.x));
        resolveHorizontal(keeper, previousX, sharedStaticSolids(stage, state, keeper));
        deltaXById.set(keeper.assignment_id, keeper.x - previousX);
        const previousY = keeper.y;
        keeper.vy = Math.min(MAX_FALL_SPEED, keeper.vy + GRAVITY * dt);
        keeper.y += keeper.vy * dt;
        resolveVertical(keeper, previousY, sharedStaticSolids(stage, state, keeper));
    }
    resolveKeeperBodies(state, previousById, deltaXById);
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
                flame.x = flame.checkpoint_x;
                flame.y = flame.checkpoint_y;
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
    normalizeSharedTeams, createSharedInitialState, sharedObjective, sharedFlame, sharedFlameById,
    keeperCanHelp, eligibleSharedPassRecipient, passSharedFlame,
    updateSharedMechanics, sharedFlameRequirementsMet, simulateSharedStep, expireSharedDisconnects
});
