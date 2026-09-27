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

module.exports = Object.freeze({
    PLAYER_WIDTH, PLAYER_HEIGHT, RUN_SPEED, JUMP_IMPULSE, GRAVITY, MAX_FALL_SPEED,
    PASS_RANGE, RESPAWN_DELAY_MS, normalizeAssignments, createInitialState, cloneState,
    overlaps, gateIsOpen, updatePressureState, eligiblePassRecipient, passFlame,
    activePlatform, setInput, simulateStep, expireDisconnects
});
