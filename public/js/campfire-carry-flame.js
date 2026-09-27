'use strict';

(function initializeCarryTheFlame(root) {
    const GAME_KEY =
        'mission.carry-the-flame';
    const EVENT_PREFIX =
        'challenge:mission02:carry-flame:';
    const local = {
        context: null,
        commandSequences: new Map(),
        missionGeneratedAtMs: null,
        missionReceivedAtMs: 0,
        syncKey: null,
        timer: null,
        busy: false
    };

    function byId(id) {
        return document.getElementById(id);
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);

        if (className) {
            node.className = className;
        }

        if (text !== undefined && text !== null) {
            node.textContent = String(text);
        }

        return node;
    }

    function currentRound() {
        return local.context &&
            local.context.snapshot &&
            local.context.snapshot.round;
    }

    function currentMission() {
        const mission =
            local.context &&
            local.context.snapshot &&
            local.context.snapshot.mission;

        return mission && mission.game_key === GAME_KEY
            ? mission
            : null;
    }

    function isCarryRound() {
        const round = currentRound();
        return Boolean(round && round.game_key === GAME_KEY);
    }

    function commandId() {
        if (
            root.crypto &&
            typeof root.crypto.randomUUID === 'function'
        ) {
            return `carry-${root.crypto.randomUUID()}`;
        }

        if (
            root.crypto &&
            typeof root.crypto.getRandomValues === 'function'
        ) {
            const bytes = new Uint8Array(16);
            root.crypto.getRandomValues(bytes);
            return `carry-${Array.from(
                bytes,
                byte => byte.toString(16).padStart(2, '0')
            ).join('')}`;
        }

        throw new Error(
            'Secure command identity is unavailable in this browser.'
        );
    }

    function nextSequence() {
        const round = currentRound();
        const mission = currentMission();
        const assignment =
            local.context && local.context.assignment;
        const key = [
            round && round.id,
            mission && mission.stage_number,
            assignment && assignment.id
        ].join(':');
        const team =
            ownTeam(mission);
        const keeper =
            team && team.state && assignment
                ? team.state.keepers.find(
                    item =>
                        Number(item.assignment_id) ===
                        Number(assignment.id)
                )
                : null;
        const authoritativeSequence =
            Number(
                keeper && keeper.last_command_sequence || 0
            );
        const next =
            Math.max(
                local.commandSequences.get(key) || 0,
                authoritativeSequence
            ) + 1;

        local.commandSequences.set(key, next);
        return next;
    }

    async function send(eventName, payload, fallbackMessage) {
        const context = local.context;

        if (!context || typeof context.emitAck !== 'function') {
            throw new Error('Live Challenge connection is unavailable.');
        }

        const response =
            await context.emitAck(eventName, payload);

        if (!response || !response.success) {
            throw new Error(
                response && (response.error || response.message) ||
                fallbackMessage
            );
        }

        return response;
    }

    function feedback(message, tone) {
        if (
            local.context &&
            typeof local.context.setFeedback === 'function'
        ) {
            local.context.setFeedback(message, tone);
        }
    }

    function ensureHostPanel() {
        let panel = byId('campfireCarryFlameHost');

        if (panel) {
            return panel;
        }

        const host = byId('campfireChallengeHostConsole');
        if (!host) {
            return null;
        }

        panel = element('section', 'carry-flame-host');
        panel.id = 'campfireCarryFlameHost';
        panel.hidden = true;

        const heading = element('div', 'carry-flame-host__heading');
        const copy = element('div');
        copy.append(
            element('span', 'carry-flame-kicker', 'MISSION 02'),
            element('h3', null, 'Carry the Flame'),
            element(
                'p',
                null,
                'Together, we carry the light of Christ.'
            )
        );

        const status = element('strong', 'carry-flame-host__status');
        status.id = 'campfireCarryFlameHostStatus';
        heading.append(copy, status);

        const actions = element('div', 'carry-flame-host__actions');
        const actionDefinitions = [
            ['campfireCarryFlamePrepare', 'Prepare Mission'],
            ['campfireCarryFlameStart', 'Start Stage'],
            ['campfireCarryFlamePause', 'Pause'],
            ['campfireCarryFlameResume', 'Resume'],
            ['campfireCarryFlameNext', 'Next Stage'],
            ['campfireCarryFlameComplete', 'Complete Round']
        ];

        actionDefinitions.forEach(
            ([id, label]) => {
                const button = element('button', 'btn btn-primary', label);
                button.id = id;
                button.type = 'button';
                button.hidden = true;
                actions.appendChild(button);
            }
        );

        const teams = element('div', 'carry-flame-host__teams');
        teams.id = 'campfireCarryFlameHostTeams';

        panel.append(heading, actions, teams);
        host.appendChild(panel);

        byId('campfireCarryFlamePrepare')
            .addEventListener('click', prepareMission);
        byId('campfireCarryFlameStart')
            .addEventListener('click', () => hostCommand('start-stage'));
        byId('campfireCarryFlamePause')
            .addEventListener('click', () => hostCommand('pause'));
        byId('campfireCarryFlameResume')
            .addEventListener('click', () => hostCommand('resume'));
        byId('campfireCarryFlameNext')
            .addEventListener('click', () => hostCommand('next-stage'));
        byId('campfireCarryFlameComplete')
            .addEventListener('click', () => hostCommand('complete'));

        return panel;
    }

    function ensureControllerPanel() {
        let panel = byId('campfireCarryFlameController');
        if (panel) {
            return panel;
        }

        const consoleNode = byId('campfireChallengeControllerConsole');
        if (!consoleNode) {
            return null;
        }

        panel = element('section', 'carry-flame-controller');
        panel.id = 'campfireCarryFlameController';
        panel.hidden = true;

        const header = element('div', 'carry-flame-controller__header');
        const role = element('strong', 'carry-flame-controller__role', 'KEEPER');
        role.id = 'campfireCarryFlameRole';
        const status = element('span', null, 'Waiting for stage');
        status.id = 'campfireCarryFlameControllerStatus';
        header.append(role, status);

        const board = element('div', 'carry-flame-board carry-flame-board--controller');
        board.id = 'campfireCarryFlameControllerBoard';
        board.setAttribute('aria-label', 'Carry the Flame stage board');

        const controls = element('div', 'carry-flame-controls');
        const up = controlButton('↑', 'up', 'Move up');
        const left = controlButton('←', 'left', 'Move left');
        const action = controlButton('ACTION', 'action', 'Pass or interact');
        action.classList.add('carry-flame-controls__action');
        const right = controlButton('→', 'right', 'Move right');
        const down = controlButton('↓', 'down', 'Move down');
        controls.append(up, left, action, right, down);

        panel.append(header, board, controls);
        consoleNode.appendChild(panel);
        return panel;
    }

    function controlButton(label, action, ariaLabel) {
        const button = element('button', 'carry-flame-control', label);
        button.type = 'button';
        button.dataset.carryAction = action;
        button.setAttribute('aria-label', ariaLabel);
        button.addEventListener(
            'click',
            () => controllerCommand(action)
        );
        return button;
    }

    function ensureProjectorPanel() {
        let panel = byId('campfireCarryFlameProjector');
        if (panel) {
            return panel;
        }

        const stage = document.querySelector('.campfire-projector-stage');
        if (!stage) {
            return null;
        }

        panel = element('section', 'carry-flame-projector');
        panel.id = 'campfireCarryFlameProjector';
        panel.hidden = true;
        panel.append(
            element('div', 'carry-flame-projector__declaration', 'Together, we carry the light of Christ.'),
            element('div', 'carry-flame-projector__teams')
        );
        panel.lastChild.id = 'campfireCarryFlameProjectorTeams';
        stage.appendChild(panel);
        return panel;
    }

    async function prepareMission() {
        if (local.busy) {
            return;
        }

        local.busy = true;
        renderHost();
        try {
            const response = await send(
                'challenge:round:create',
                { game_key: GAME_KEY },
                'Unable to prepare Carry the Flame.'
            );
            feedback(
                `Carry the Flame Round ${response.round_number} prepared. Assign 3–5 Keepers per Campfire.`,
                'success'
            );
        } catch (error) {
            feedback(error.message, 'error');
        } finally {
            local.busy = false;
            renderHost();
        }
    }

    async function hostCommand(action, extra = {}) {
        const round = currentRound();
        if (!round || local.busy) {
            return;
        }

        local.busy = true;
        renderHost();
        try {
            await send(
                `${EVENT_PREFIX}${action}`,
                { round_id: round.id, ...extra },
                `Unable to ${action.replaceAll('-', ' ')}.`
            );
            feedback(
                `Carry the Flame: ${action.replaceAll('-', ' ')} complete.`,
                'success'
            );
        } catch (error) {
            feedback(error.message, 'error');
        } finally {
            local.busy = false;
            renderHost();
        }
    }

    async function resetCampfire(team) {
        const confirmed =
            root.confirm(
                `Reset ${team.name || 'this Campfire'} to the stage start? This adds one retry penalty.`
            );

        if (!confirmed) {
            return;
        }

        return hostCommand(
            'reset-campfire',
            {
                campfire_id: team.campfire_id,
                confirmed: true
            }
        );
    }

    async function controllerCommand(action) {
        const context = local.context;
        const round = currentRound();
        const mission = currentMission();
        const assignment = context && context.assignment;

        if (
            !round ||
            !mission ||
            !assignment ||
            !context.leasePayload ||
            mission.phase !== 'active' ||
            round.status !== 'active' ||
            local.busy
        ) {
            feedback('Recover an active Keeper controller before moving.', 'error');
            return;
        }

        local.busy = true;
        renderController();
        try {
            const payload = {
                round_id: round.id,
                stage_number: mission.stage_number,
                command_id: commandId(),
                command_sequence: nextSequence(),
                ...context.leasePayload
            };
            const event = action === 'action'
                ? `${EVENT_PREFIX}action`
                : `${EVENT_PREFIX}move`;

            if (action !== 'action') {
                payload.direction = action;
            }

            const response = await send(
                event,
                payload,
                'Unable to apply Keeper command.'
            );

            if (!response.accepted) {
                feedback(
                    `Move blocked: ${String(response.reason || 'not available').replaceAll('-', ' ')}.`,
                    'error'
                );
            } else if (response.completed) {
                feedback(
                    `Beacon lit! +${Number(response.stage_score || 0)} points.`,
                    'success'
                );
            } else {
                feedback(
                    String(response.reason || 'Command accepted').replaceAll('-', ' '),
                    'success'
                );
            }
        } catch (error) {
            feedback(error.message, 'error');
        } finally {
            local.busy = false;
            renderController();
        }
    }

    function ownTeam(mission) {
        const assignment =
            local.context && local.context.assignment;

        if (!assignment || !mission || !Array.isArray(mission.teams)) {
            return null;
        }

        return mission.teams.find(
            team => Number(team.campfire_id) === Number(assignment.campfire_id)
        ) || null;
    }

    function plateHeld(stage, teamState, plate) {
        return Boolean(
            teamState &&
            teamState.keepers.some(
                keeper =>
                    Number(keeper.x) === Number(plate.x) &&
                    Number(keeper.y) === Number(plate.y)
            )
        );
    }

    function gateOpen(stage, teamState, gate) {
        return gate.requiredPlateIds.every(
            id => {
                const plate = stage.plates.find(item => item.id === id);
                return plate && plateHeld(stage, teamState, plate);
            }
        );
    }

    function drawBoard(container, mission, team, compact) {
        if (!container) {
            return;
        }

        container.replaceChildren();
        if (!mission || !mission.stage || !team || !team.state) {
            container.appendChild(
                element('p', 'carry-flame-empty', 'Stage board appears when play starts.')
            );
            return;
        }

        const stage = mission.stage;
        const teamState = team.state;
        container.style.setProperty('--carry-columns', String(stage.width));
        container.classList.toggle('carry-flame-board--compact', Boolean(compact));

        for (let y = 0; y < stage.height; y += 1) {
            for (let x = 0; x < stage.width; x += 1) {
                const cell = element('span', 'carry-flame-tile');
                cell.dataset.x = String(x);
                cell.dataset.y = String(y);
                const at = item => Number(item.x) === x && Number(item.y) === y;
                const wall = stage.walls.some(at);
                const plate = stage.plates.find(at);
                const gate = stage.gates.find(at);
                const relay = stage.relayEdges.some(
                    edge => at(edge.a) || at(edge.b)
                );
                const hazard = stage.hazards.some(at);
                const beacon = at(stage.beacon);
                const keeper = teamState.keepers.find(at);
                const flame = at(teamState.flame);

                if (wall) {
                    cell.classList.add('is-wall');
                    cell.textContent = '■';
                    cell.setAttribute('aria-label', 'Wall');
                } else if (gate) {
                    const open = gateOpen(stage, teamState, gate);
                    cell.classList.add(open ? 'is-gate-open' : 'is-gate');
                    cell.textContent = open ? '⌁' : '▥';
                    cell.setAttribute('aria-label', open ? 'Open gate' : 'Closed gate');
                } else if (plate) {
                    const held = plateHeld(stage, teamState, plate);
                    cell.classList.add(held ? 'is-plate-active' : 'is-plate');
                    cell.textContent = '●';
                    cell.setAttribute('aria-label', held ? 'Active pressure plate' : 'Pressure plate');
                } else if (hazard) {
                    cell.classList.add('is-hazard');
                    cell.textContent = '✦';
                    cell.setAttribute('aria-label', 'Flame hazard');
                } else if (relay) {
                    cell.classList.add('is-relay');
                    cell.textContent = '≈';
                    cell.setAttribute('aria-label', 'Relay gap edge');
                } else if (beacon) {
                    cell.classList.add('is-beacon');
                    cell.textContent = '◇';
                    cell.setAttribute('aria-label', 'Beacon');
                }

                if (keeper) {
                    const marker = element(
                        'strong',
                        'carry-flame-keeper',
                        `K${Number(keeper.slot_number)}`
                    );
                    if (keeper.disconnected_at_ms !== null) {
                        marker.classList.add('is-frozen');
                    }
                    if (
                        Number(teamState.flame.bearer_assignment_id) ===
                        Number(keeper.assignment_id)
                    ) {
                        marker.classList.add('is-bearer');
                        marker.setAttribute('aria-label', `Keeper ${keeper.slot_number}, Flame Bearer`);
                    }
                    cell.appendChild(marker);
                }

                if (
                    flame &&
                    !keeper
                ) {
                    const flameNode = element('strong', 'carry-flame-flame', '◆');
                    flameNode.setAttribute('aria-label', 'Shared Flame');
                    cell.appendChild(flameNode);
                }

                container.appendChild(cell);
            }
        }
    }

    function displayedRemainingMs(mission) {
        if (!mission || !mission.timer) {
            return 0;
        }

        const elapsed =
            mission.phase === 'active' && !mission.timer.paused
                ? Math.max(0, Date.now() - local.missionReceivedAtMs)
                : 0;

        return Math.max(0, Number(mission.timer.remaining_ms || 0) - elapsed);
    }

    function timerText(mission) {
        const seconds = Math.ceil(displayedRemainingMs(mission) / 1000);
        return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    function renderHost() {
        const panel = ensureHostPanel();
        if (!panel) {
            return;
        }

        const canManage = Boolean(
            local.context &&
            local.context.snapshot &&
            local.context.snapshot.can_manage
        );
        const round = currentRound();
        const mission = currentMission();
        const genericButtons = [
            'campfireChallengeRoundStart',
            'campfireChallengeRoundPause',
            'campfireChallengeRoundResume',
            'campfireChallengeRoundComplete'
        ];

        genericButtons.forEach(
            id => {
                const button = byId(id);
                if (button && isCarryRound()) {
                    button.hidden = true;
                }
            }
        );

        panel.hidden = !canManage || (round && !isCarryRound());
        if (panel.hidden) {
            return;
        }

        const prepare = byId('campfireCarryFlamePrepare');
        const start = byId('campfireCarryFlameStart');
        const pause = byId('campfireCarryFlamePause');
        const resume = byId('campfireCarryFlameResume');
        const next = byId('campfireCarryFlameNext');
        const complete = byId('campfireCarryFlameComplete');
        const connected = Boolean(local.context.connected);

        prepare.hidden = Boolean(round && !['completed', 'cancelled'].includes(round.status));
        start.hidden = !Boolean(mission && mission.can_start_stage);
        pause.hidden = !Boolean(mission && mission.phase === 'active' && round.status === 'active');
        resume.hidden = !Boolean(mission && mission.phase === 'active' && round.status === 'paused');
        next.hidden = !Boolean(mission && mission.can_next_stage);
        complete.hidden = !Boolean(mission && mission.can_complete_round);
        [prepare, start, pause, resume, next, complete].forEach(
            button => {
                button.disabled = local.busy || !connected;
            }
        );

        const status = byId('campfireCarryFlameHostStatus');
        if (status) {
            status.textContent = mission
                ? `Stage ${mission.stage_number}/3 · ${mission.stage.title} · ${timerText(mission)} · ${mission.phase}`
                : 'Prepare the Mission when Campfires are ready';
        }

        const teamsNode = byId('campfireCarryFlameHostTeams');
        if (teamsNode) {
            teamsNode.replaceChildren();
            (mission && mission.teams || []).forEach(
                team => {
                    const card = element('article', 'carry-flame-host-team');
                    const summary = element(
                        'span',
                        null,
                        `${team.completed ? '✓ Complete' : 'In play'} · ${team.retry_count} retries · ${team.challenge_score} points`
                    );
                    card.append(
                        element('strong', null, team.name || 'Campfire'),
                        summary
                    );

                    if (mission.phase === 'active' && !team.completed) {
                        const reset = element('button', 'btn btn-outline btn-sm', 'Reset Campfire');
                        reset.type = 'button';
                        reset.disabled = local.busy;
                        reset.addEventListener('click', () => resetCampfire(team));
                        card.appendChild(reset);
                    }
                    teamsNode.appendChild(card);
                }
            );
        }
    }

    function renderController() {
        const panel = ensureControllerPanel();
        if (!panel) {
            return;
        }

        const mission = currentMission();
        const assignment = local.context && local.context.assignment;
        const team = ownTeam(mission);
        panel.hidden = !isCarryRound();
        if (panel.hidden) {
            return;
        }

        const role = byId('campfireCarryFlameRole');
        const status = byId('campfireCarryFlameControllerStatus');
        const keeper =
            team && team.state && assignment
                ? team.state.keepers.find(
                    item => Number(item.assignment_id) === Number(assignment.id)
                )
                : null;
        const bearer = Boolean(
            keeper &&
            Number(team.state.flame.bearer_assignment_id) === Number(keeper.assignment_id)
        );

        if (role) {
            role.textContent = bearer ? 'FLAME BEARER' : 'KEEPER';
            role.classList.toggle('is-bearer', bearer);
        }
        if (status) {
            status.textContent = mission
                ? `Stage ${mission.stage_number}: ${mission.stage.title} · ${timerText(mission)}${team && team.completed ? ' · Beacon lit' : ''}`
                : 'Waiting for the host';
        }

        drawBoard(
            byId('campfireCarryFlameControllerBoard'),
            mission,
            team,
            false
        );

        const enabled = Boolean(
            mission &&
            mission.phase === 'active' &&
            currentRound() &&
            currentRound().status === 'active' &&
            assignment &&
            local.context.leasePayload &&
            !team.completed &&
            !local.busy
        );
        panel.querySelectorAll('[data-carry-action]')
            .forEach(button => {
                button.disabled = !enabled;
            });
    }

    function renderProjector() {
        const panel = ensureProjectorPanel();
        if (!panel) {
            return;
        }

        const mission = currentMission();
        panel.hidden = !mission;
        if (!mission) {
            return;
        }

        const gameLabel = byId('campfireChallengeProjectorGame');
        if (gameLabel) {
            gameLabel.textContent = `Carry the Flame · Stage ${mission.stage_number}: ${mission.stage.title}`;
        }
        const projectorTimer = byId('campfireChallengeProjectorTimer');
        if (projectorTimer) {
            projectorTimer.textContent = timerText(mission);
        }
        const projectorStatus = byId('campfireChallengeProjectorStatus');
        if (projectorStatus) {
            projectorStatus.textContent = mission.phase === 'mission-complete'
                ? 'Mission Complete'
                : mission.phase === 'resolved'
                    ? 'Stage Resolved'
                    : mission.phase === 'prepared'
                        ? 'Ready'
                        : 'Carry Together';
        }

        const teamsNode = byId('campfireCarryFlameProjectorTeams');
        teamsNode.replaceChildren();
        mission.teams.forEach(
            team => {
                const card = element('article', 'carry-flame-projector-team');
                const heading = element('header');
                heading.append(
                    element('h3', null, team.name || 'Campfire'),
                    element(
                        'strong',
                        null,
                        team.completed
                            ? `BEACON LIT · ${team.stage_score}`
                            : `${team.retry_count} retries · ${team.challenge_score} points`
                    )
                );
                const board = element('div', 'carry-flame-board carry-flame-board--projector');
                drawBoard(board, mission, team, true);
                card.append(heading, board);
                teamsNode.appendChild(card);
            }
        );

        if (mission.results && mission.results.length > 0) {
            const results = element('div', 'carry-flame-results');
            const top = mission.results.filter(item => item.rank === 1);
            results.appendChild(
                element(
                    'h2',
                    null,
                    top.length > 1
                        ? `TIE — ${top.map(item => item.name).join(' & ')}`
                        : `${top[0].name} carries the Flame!`
                )
            );
            mission.results.forEach(
                item => results.appendChild(
                    element(
                        'p',
                        null,
                        `#${item.rank} ${item.name} · ${item.total_score} points · ${item.total_retries} retries`
                    )
                )
            );
            teamsNode.appendChild(results);
        }
    }

    function tick() {
        const mission = currentMission();
        if (!mission) {
            return;
        }

        renderHost();
        renderController();
        renderProjector();

        if (
            mission.phase === 'active' &&
            displayedRemainingMs(mission) <= 0
        ) {
            const round = currentRound();
            const key = `${round.id}:${mission.stage_number}`;
            if (local.syncKey !== key) {
                local.syncKey = key;
                send(
                    `${EVENT_PREFIX}sync`,
                    { round_id: round.id },
                    'Unable to synchronize stage timer.'
                ).catch(() => {
                    local.syncKey = null;
                });
            }
        }
    }

    function render(context) {
        local.context = context;
        const mission = currentMission();

        if (
            mission &&
            mission.generated_at_ms !== local.missionGeneratedAtMs
        ) {
            local.missionGeneratedAtMs = mission.generated_at_ms;
            local.missionReceivedAtMs = Date.now();
            if (mission.phase !== 'active') {
                local.syncKey = null;
            }
        }

        renderHost();
        renderController();
        renderProjector();

        if (!local.timer) {
            local.timer = root.setInterval(tick, 250);
        }
    }

    root.CampfireCarryFlame = Object.freeze({
        render
    });
})(window);
