'use strict';

(function initializeCarryTheFlame(root) {
    const GAME_KEY = 'mission.carry-the-flame';
    const EVENT_PREFIX = 'challenge:mission02:carry-flame:';
    const INTERPOLATION_MS = 100;
    const LOCAL_RECONCILIATION = 0.24;
    const PREDICTED_RUN_SPEED = 250;
    const KEEPER_COLORS = ['#57d6ff', '#ff7ca8', '#8bf59a', '#ffd166', '#b69cff'];
    const local = {
        context: null,
        commandSequences: new Map(),
        missionGeneratedAtMs: null,
        missionReceivedAtMs: 0,
        syncKey: null,
        timer: null,
        animationFrame: null,
        lastFrameAt: 0,
        renderKeepers: new Map(),
        held: { left: false, right: false },
        hostBusy: false
    };

    const byId = id => document.getElementById(id);

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function currentRound() {
        return local.context?.snapshot?.round || null;
    }

    function currentMission() {
        const mission = local.context?.snapshot?.mission;
        return mission?.game_key === GAME_KEY ? mission : null;
    }

    function isCarryRound() {
        return currentRound()?.game_key === GAME_KEY;
    }

    function ownTeam(mission = currentMission()) {
        const assignment = local.context?.assignment;
        return assignment && mission?.teams?.find(team => Number(team.campfire_id) === Number(assignment.campfire_id)) || null;
    }

    function commandId() {
        if (root.crypto?.randomUUID) return `carry-${root.crypto.randomUUID()}`;
        if (root.crypto?.getRandomValues) {
            const bytes = new Uint8Array(16);
            root.crypto.getRandomValues(bytes);
            return `carry-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
        }
        throw new Error('Secure command identity is unavailable in this browser.');
    }

    function nextSequence() {
        const round = currentRound();
        const mission = currentMission();
        const assignment = local.context?.assignment;
        const key = `${round?.id}:${mission?.stage_number}:${assignment?.id}`;
        const keeper = ownTeam(mission)?.state?.keepers?.find(item => Number(item.assignment_id) === Number(assignment?.id));
        const authoritative = Number(keeper?.last_command_sequence || 0);
        const next = Math.max(local.commandSequences.get(key) || 0, authoritative) + 1;
        local.commandSequences.set(key, next);
        return next;
    }

    async function send(eventName, payload, fallbackMessage) {
        if (!local.context || typeof local.context.emitAck !== 'function') throw new Error('Live Challenge connection is unavailable.');
        const response = await local.context.emitAck(eventName, payload);
        if (!response?.success) throw new Error(response?.error || response?.message || fallbackMessage);
        return response;
    }

    function feedback(message, tone) {
        local.context?.setFeedback?.(message, tone);
    }

    function ensureHostPanel() {
        let panel = byId('campfireCarryFlameHost');
        if (panel) return panel;
        const host = byId('campfireChallengeHostConsole');
        if (!host) return null;
        panel = element('section', 'carry-flame-host');
        panel.id = 'campfireCarryFlameHost';
        panel.hidden = true;
        const heading = element('div', 'carry-flame-host__heading');
        const copy = element('div');
        copy.append(element('span', 'carry-flame-kicker', 'MISSION 02'), element('h3', null, 'Carry the Flame'), element('p', null, 'Together, we carry the light of Christ.'));
        const status = element('strong', 'carry-flame-host__status');
        status.id = 'campfireCarryFlameHostStatus';
        heading.append(copy, status);
        const actions = element('div', 'carry-flame-host__actions');
        [
            ['campfireCarryFlamePrepare', 'Prepare Carry the Flame', 'prepare'],
            ['campfireCarryFlameStart', 'Start Stage', 'start-stage'],
            ['campfireCarryFlamePause', 'Pause', 'pause'],
            ['campfireCarryFlameResume', 'Resume', 'resume'],
            ['campfireCarryFlameNext', 'Next Stage', 'next-stage'],
            ['campfireCarryFlameComplete', 'Complete Round', 'complete']
        ].forEach(([id, label, action]) => {
            const button = element('button', 'btn btn-primary', label);
            button.id = id; button.type = 'button'; button.hidden = true;
            button.addEventListener('click', action === 'prepare' ? prepareMission : () => hostCommand(action));
            actions.appendChild(button);
        });
        const teams = element('div', 'carry-flame-host__teams');
        teams.id = 'campfireCarryFlameHostTeams';
        panel.append(heading, actions, teams);
        host.appendChild(panel);
        return panel;
    }

    function roundButton(label, className, ariaLabel) {
        const button = element('button', `carry-flame-control ${className}`, label);
        button.type = 'button';
        button.setAttribute('aria-label', ariaLabel);
        return button;
    }

    function setHeldControl(control, pressed) {
        const next = Boolean(pressed);
        if (local.held[control] === next) return;
        local.held[control] = next;
        void sendControllerInput(control, next);
    }

    function bindHeldInput(button, control) {
        button.addEventListener('pointerdown', event => {
            event.preventDefault();
            button.setPointerCapture?.(event.pointerId);
            setHeldControl(control, true);
        });

        [
            'pointerup',
            'pointercancel',
            'lostpointercapture'
        ].forEach(name => {
            button.addEventListener(
                name,
                () => setHeldControl(control, false)
            );
        });
    }

    function bindJoystick(dpad, center) {
        let activePointer = null;

        dpad.style.touchAction = 'none';

        const update = event => {
            const rect = dpad.getBoundingClientRect();
            const middleX = rect.left + rect.width / 2;
            const dx = event.clientX - middleX;
            const deadZone = Math.max(10, rect.width * 0.12);

            let direction = 0;

            if (dx < -deadZone) {
                direction = -1;
            } else if (dx > deadZone) {
                direction = 1;
            }

            setHeldControl('left', direction < 0);
            setHeldControl('right', direction > 0);

            const maxTravel = Math.max(12, rect.width * 0.22);
            const visualX = Math.max(
                -maxTravel,
                Math.min(maxTravel, dx)
            );

            center.style.translate = `${visualX}px 0`;
        };

        const release = () => {
            activePointer = null;
            center.style.translate = '0 0';
            setHeldControl('left', false);
            setHeldControl('right', false);
        };

        dpad.addEventListener('pointerdown', event => {
            if (activePointer !== null) return;

            event.preventDefault();
            activePointer = event.pointerId;

            try {
                dpad.setPointerCapture?.(event.pointerId);
            } catch {}

            update(event);
        });

        dpad.addEventListener('pointermove', event => {
            if (event.pointerId !== activePointer) return;
            event.preventDefault();
            update(event);
        });

        dpad.addEventListener('pointerup', event => {
            if (event.pointerId !== activePointer) return;
            event.preventDefault();
            release();
        });

        dpad.addEventListener('pointercancel', release);
        dpad.addEventListener('lostpointercapture', release);
    }

    function bindKeyboardControls() {
        if (local.keyboardControlsBound) return;
        local.keyboardControlsBound = true;

        const typingTarget = target => {
            const tag = String(target?.tagName || '').toLowerCase();
            return (
                tag === 'input' ||
                tag === 'textarea' ||
                tag === 'select' ||
                Boolean(target?.isContentEditable)
            );
        };

        const directionForKey = key => {
            const normalized = String(key || '').toLowerCase();

            if (
                normalized === 'arrowleft' ||
                normalized === 'a'
            ) {
                return 'left';
            }

            if (
                normalized === 'arrowright' ||
                normalized === 'd'
            ) {
                return 'right';
            }

            return null;
        };

        root.addEventListener('keydown', event => {
            if (typingTarget(event.target) || !controllerAvailable()) {
                return;
            }

            const direction = directionForKey(event.key);

            if (direction) {
                event.preventDefault();
                setHeldControl(direction, true);
                return;
            }

            const key = String(event.key || '').toLowerCase();

            if (
                key === ' ' ||
                key === 'arrowup' ||
                key === 'w'
            ) {
                event.preventDefault();

                if (!event.repeat) {
                    void sendControllerInput('jump', true);
                }
            }
        });

        root.addEventListener('keyup', event => {
            if (typingTarget(event.target)) return;

            const direction = directionForKey(event.key);

            if (direction) {
                event.preventDefault();
                setHeldControl(direction, false);
            }
        });

        root.addEventListener('blur', () => {
            setHeldControl('left', false);
            setHeldControl('right', false);
        });
    }

    function ensureControllerPanel() {
        let panel = byId('campfireCarryFlameController');
        if (panel) return panel;
        const consoleNode = byId('campfireChallengeControllerConsole');
        if (!consoleNode) return null;
        panel = element('section', 'carry-flame-controller');
        panel.id = 'campfireCarryFlameController'; panel.hidden = true;
        const header = element('div', 'carry-flame-controller__header');
        const role = element('strong', 'carry-flame-controller__role', 'KEEPER'); role.id = 'campfireCarryFlameRole';
        const status = element('span', null, 'Waiting for host…'); status.id = 'campfireCarryFlameControllerStatus';
        header.append(role, status);
        const viewport = element('div', 'carry-flame-viewport carry-flame-viewport--controller');
        const canvas = element('canvas', 'carry-flame-canvas'); canvas.id = 'campfireCarryFlameControllerCanvas'; canvas.setAttribute('aria-label', 'Side-view Carry the Flame platform world');
        const prompt = element('div', 'carry-flame-prompt', 'Work together.'); prompt.id = 'campfireCarryFlamePrompt';
        const tutorial = element('div', 'carry-flame-tutorial'); tutorial.id = 'campfireCarryFlameTutorial';
        tutorial.append(
            element('h3', null, 'CARRY THE FLAME'),
            element('p', null, 'Work together. Jump and help each other reach the Flame.'),
            element('p', null, 'Bring the Flame to the Beacon. When it lights, EVERYONE must reach the Exit.'),
            element('p', 'carry-flame-tutorial__controls', 'Move — left controller · Jump — right button · Pass Flame — appears when a teammate is close'),
            element('strong', 'carry-flame-ready', 'READY')
        );
        viewport.append(canvas, prompt, tutorial);
        const controls = element('div', 'carry-flame-gamepad');
        const dpad = element('div', 'carry-flame-dpad');
        dpad.setAttribute(
            'aria-label',
            'Move left or right'
        );
        const up = roundButton('↑', 'carry-flame-dpad__up is-unavailable', 'Up unavailable in this stage'); up.disabled = true;
        const left = roundButton('←', 'carry-flame-dpad__left', 'Move left'); left.dataset.carryInput = 'left';
        const center = element('span', 'carry-flame-dpad__center', '●'); center.setAttribute('aria-hidden', 'true');
        const right = roundButton('→', 'carry-flame-dpad__right', 'Move right'); right.dataset.carryInput = 'right';
        const down = roundButton('↓', 'carry-flame-dpad__down is-unavailable', 'Down unavailable in this stage'); down.disabled = true;
        dpad.append(up, left, center, right, down);
        bindJoystick(dpad, center);
        bindKeyboardControls();
        const actions = element('div', 'carry-flame-action-pad');
        const jump = roundButton('⇧ JUMP', 'carry-flame-jump', 'Jump'); jump.id = 'campfireCarryFlameJump'; jump.dataset.carryInput = 'jump';
        jump.addEventListener('pointerdown', event => {
            event.preventDefault();
            void sendControllerInput('jump', true);
        });
        const pass = roundButton('🔥 PASS FLAME', 'carry-flame-pass', 'Pass Flame to nearby teammate'); pass.id = 'campfireCarryFlamePass'; pass.hidden = true;
        pass.addEventListener('click', passFlame);
        actions.append(jump, pass);
        controls.append(dpad, actions);
        panel.append(header, viewport, controls);
        consoleNode.appendChild(panel);
        return panel;
    }

    function ensureProjectorPanel() {
        let panel = byId('campfireCarryFlameProjector');
        if (panel) return panel;
        const stage = document.querySelector('.campfire-projector-stage');
        if (!stage) return null;
        panel = element('section', 'carry-flame-projector'); panel.id = 'campfireCarryFlameProjector'; panel.hidden = true;
        panel.append(element('div', 'carry-flame-projector__declaration', 'Together, we carry the light of Christ.'), element('div', 'carry-flame-projector__teams'));
        panel.lastChild.id = 'campfireCarryFlameProjectorTeams';
        stage.appendChild(panel);
        return panel;
    }

    async function prepareMission() {
        if (local.hostBusy) return;
        local.hostBusy = true; renderHost();
        try {
            const response = await send('challenge:round:create', { game_key: GAME_KEY }, 'Unable to prepare Carry the Flame.');
            feedback(`Carry the Flame Round ${response.round_number} prepared. Assign 3–5 Keepers per Campfire.`, 'success');
        } catch (error) { feedback(error.message, 'error'); }
        finally { local.hostBusy = false; renderHost(); }
    }

    async function hostCommand(action, extra = {}) {
        const round = currentRound();
        if (!round || local.hostBusy) return;
        local.hostBusy = true; renderHost();
        try {
            await send(`${EVENT_PREFIX}${action}`, { round_id: round.id, ...extra }, `Unable to ${action.replaceAll('-', ' ')}.`);
            feedback(`Carry the Flame: ${action.replaceAll('-', ' ')} complete.`, 'success');
        } catch (error) { feedback(error.message, 'error'); }
        finally { local.hostBusy = false; renderHost(); }
    }

    async function resetCampfire(team) {
        if (!root.confirm(`Reset ${team.name || 'this Campfire'} to the stage start? This adds one retry penalty.`)) return;
        return hostCommand('reset-campfire', { campfire_id: team.campfire_id, confirmed: true });
    }

    function controllerAvailable() {
        const mission = currentMission(), round = currentRound();
        return Boolean(mission?.phase === 'active' && round?.status === 'active' && local.context?.assignment && local.context?.leasePayload && !ownTeam(mission)?.completed);
    }

    async function sendControllerInput(control, pressed) {
        if (!controllerAvailable()) {
            if (pressed) feedback('Waiting for an active Keeper controller.', 'error');
            return;
        }
        const round = currentRound(), mission = currentMission();
        try {
            const response = await send(`${EVENT_PREFIX}input`, {
                round_id: round.id, stage_number: mission.stage_number,
                command_id: commandId(), command_sequence: nextSequence(),
                control, pressed: Boolean(pressed), ...local.context.leasePayload
            }, 'Unable to send Keeper input.');
            if (!response.accepted) feedback(`Input blocked: ${String(response.reason || 'not available').replaceAll('-', ' ')}.`, 'error');
        } catch (error) {
            local.held[control] = false;
            feedback(error.message, 'error');
        }
    }

    async function passFlame() {
        if (!controllerAvailable()) return;
        const round = currentRound(), mission = currentMission();
        try {
            const response = await send(`${EVENT_PREFIX}pass-flame`, {
                round_id: round.id, stage_number: mission.stage_number,
                command_id: commandId(), command_sequence: nextSequence(),
                ...local.context.leasePayload
            }, 'Unable to pass the Flame.');
            feedback(response.accepted ? 'Flame passed!' : 'Move closer to an eligible teammate.', response.accepted ? 'success' : 'error');
        } catch (error) { feedback(error.message, 'error'); }
    }

    function displayedRemainingMs(mission) {
        if (!mission?.timer || mission.phase === 'prepared') return null;
        const elapsed = mission.phase === 'active' && !mission.timer.paused ? Math.max(0, Date.now() - local.missionReceivedAtMs) : 0;
        return Math.max(0, Number(mission.timer.remaining_ms || 0) - elapsed);
    }

    function timerText(mission) {
        const remaining = displayedRemainingMs(mission);
        if (remaining === null) return 'READY';
        const seconds = Math.ceil(remaining / 1000);
        return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    }

    function renderHost() {
        const panel = ensureHostPanel(); if (!panel) return;
        const canManage = Boolean(local.context?.snapshot?.can_manage), round = currentRound(), mission = currentMission();
        ['campfireChallengeRoundStart', 'campfireChallengeRoundPause', 'campfireChallengeRoundResume', 'campfireChallengeRoundComplete'].forEach(id => {
            const button = byId(id); if (button && isCarryRound()) button.hidden = true;
        });
        panel.hidden = !canManage || Boolean(round && !isCarryRound());
        if (panel.hidden) return;
        const definitions = {
            campfireCarryFlamePrepare: !Boolean(round && !['completed', 'cancelled'].includes(round.status)),
            campfireCarryFlameStart: Boolean(mission?.can_start_stage),
            campfireCarryFlamePause: Boolean(mission?.phase === 'active' && round?.status === 'active'),
            campfireCarryFlameResume: Boolean(mission?.phase === 'active' && round?.status === 'paused'),
            campfireCarryFlameNext: Boolean(mission?.can_next_stage),
            campfireCarryFlameComplete: Boolean(mission?.can_complete_round)
        };
        Object.entries(definitions).forEach(([id, visible]) => {
            const button = byId(id); button.hidden = !visible; button.disabled = local.hostBusy || !local.context?.connected;
        });
        byId('campfireCarryFlameHostStatus').textContent = mission
            ? `Stage ${mission.stage_number}/3 · ${mission.stage.title} · ${timerText(mission)} · ${mission.phase}`
            : 'Prepare the Mission when Campfires are ready';
        const teamsNode = byId('campfireCarryFlameHostTeams'); teamsNode.replaceChildren();
        (mission?.teams || []).forEach(team => {
            const card = element('article', 'carry-flame-host-team');
            card.append(element('strong', null, team.name || 'Campfire'), element('span', null, `${team.controller_count} Keepers · ${team.ready ? 'Ready' : 'Needs 3–5'} · ${team.completed ? 'Stage cleared' : `${team.retry_count} falls`} · ${team.challenge_score} points`));
            if (mission.phase === 'active' && !team.completed) {
                const reset = element('button', 'btn btn-outline btn-sm', 'Reset Team Stage'); reset.type = 'button'; reset.disabled = local.hostBusy;
                reset.addEventListener('click', () => resetCampfire(team)); card.appendChild(reset);
            }
            teamsNode.appendChild(card);
        });
    }

    function renderController() {
        const panel = ensureControllerPanel(); if (!panel) return;
        const mission = currentMission(), assignment = local.context?.assignment, team = ownTeam(mission);
        panel.hidden = !isCarryRound(); if (panel.hidden) return;
        const keeper = team?.state?.keepers?.find(item => Number(item.assignment_id) === Number(assignment?.id));
        const bearer = Boolean(keeper && Number(team.state.flame.bearer_assignment_id) === Number(keeper.assignment_id));
        const role = byId('campfireCarryFlameRole'); role.textContent = bearer ? `🔥 K${keeper.slot_number} · FLAME BEARER` : keeper ? `K${keeper.slot_number} · KEEPER` : 'KEEPER';
        role.style.setProperty('--keeper-color', keeper ? KEEPER_COLORS[(keeper.slot_number - 1) % KEEPER_COLORS.length] : KEEPER_COLORS[0]);
        role.classList.toggle('is-bearer', bearer);
        byId('campfireCarryFlameControllerStatus').textContent = mission ? `${mission.stage.title} · ${timerText(mission)}` : 'Waiting for host…';
        byId('campfireCarryFlamePrompt').textContent = team?.state?.message || (mission?.phase === 'prepared' ? 'Waiting for host…' : 'Work together.');
        byId('campfireCarryFlameTutorial').hidden = !(mission?.stage_number === 1 && mission?.phase === 'prepared');
        const enabled = controllerAvailable();
        panel.querySelectorAll('[data-carry-input]').forEach(button => { button.disabled = !enabled; });
        const pass = byId('campfireCarryFlamePass');
        pass.hidden = !Boolean(bearer && keeper.pass_eligible_assignment_id && enabled);
        pass.disabled = !enabled;
    }

    function renderProjector() {
        const panel = ensureProjectorPanel(); if (!panel) return;
        const mission = currentMission(); panel.hidden = !mission; if (!mission) return;
        const gameLabel = byId('campfireChallengeProjectorGame'); if (gameLabel) gameLabel.textContent = `Carry the Flame · Stage ${mission.stage_number}: ${mission.stage.title}`;
        const projectorTimer = byId('campfireChallengeProjectorTimer'); if (projectorTimer) projectorTimer.textContent = timerText(mission);
        const status = byId('campfireChallengeProjectorStatus');
        if (status) status.textContent = mission.phase === 'mission-complete' ? 'Mission Complete' : mission.phase === 'resolved' ? 'Stage Resolved' : mission.phase === 'prepared' ? 'READY · Waiting for host…' : 'Carry the Flame together';
        const teamsNode = byId('campfireCarryFlameProjectorTeams');
        const existing = new Map([...teamsNode.querySelectorAll('[data-campfire-id]')].map(node => [Number(node.dataset.campfireId), node]));
        mission.teams.forEach(team => {
            let card = existing.get(Number(team.campfire_id));
            if (!card) {
                card = element('article', 'carry-flame-projector-team'); card.dataset.campfireId = String(team.campfire_id);
                const heading = element('header'); heading.append(element('h3'), element('strong'));
                const viewport = element('div', 'carry-flame-viewport carry-flame-viewport--projector');
                const canvas = element('canvas', 'carry-flame-canvas'); canvas.dataset.campfireCanvas = String(team.campfire_id); canvas.setAttribute('aria-label', `${team.name || 'Campfire'} side-view platform world`);
                const message = element('div', 'carry-flame-prompt'); message.dataset.campfirePrompt = String(team.campfire_id);
                viewport.append(canvas, message); card.append(heading, viewport); teamsNode.appendChild(card);
            }
            card.querySelector('h3').textContent = team.name || 'Campfire';
            card.querySelector('header strong').textContent = team.completed ? `STAGE CLEARED · ${team.stage_score}` : `${team.retry_count} falls · ${team.challenge_score} points`;
            card.querySelector('[data-campfire-prompt]').textContent = team.state?.message || (mission.phase === 'prepared' ? 'READY · Waiting for host…' : 'Preparing world…');
            existing.delete(Number(team.campfire_id));
        });
        existing.forEach(card => card.remove());
        const oldResults = teamsNode.querySelector('.carry-flame-results'); oldResults?.remove();
        if (mission.results?.length) {
            const results = element('div', 'carry-flame-results');
            const top = mission.results.filter(item => item.rank === 1);
            results.appendChild(element('h2', null, top.length > 1 ? `TIE — ${top.map(item => item.name).join(' & ')}` : `${top[0].name} carries the Flame!`));
            mission.results.forEach(item => results.appendChild(element('p', null, `#${item.rank} ${item.name} · ${item.total_score} points · ${item.total_retries} falls`)));
            teamsNode.appendChild(results);
        }
    }

    function keeperRenderState(
        team,
        keeper,
        ownAssignmentId,
        deltaSeconds
    ) {
        const key =
            `${team.campfire_id}:${keeper.assignment_id}`;

        let rendered =
            local.renderKeepers.get(key);

        if (!rendered) {
            rendered = {
                x: keeper.x,
                y: keeper.y
            };
        }

        if (
            Number(keeper.assignment_id) ===
            Number(ownAssignmentId)
        ) {
            const direction =
                Number(local.held.right) -
                Number(local.held.left);

            // Immediate local horizontal response. Do not pull the Keeper
            // toward the same stale authoritative X every animation frame.
            rendered.x +=
                direction *
                PREDICTED_RUN_SPEED *
                deltaSeconds;

            const horizontalError =
                keeper.x - rendered.x;

            // When the player releases the stick, settle quickly onto the
            // server position. While moving, only correct meaningful drift.
            if (
                direction === 0 ||
                Math.abs(horizontalError) > 72
            ) {
                rendered.x +=
                    horizontalError *
                    LOCAL_RECONCILIATION;
            }

            // Vertical physics remains authoritative. Smooth each new server
            // jump/fall position rather than inventing client-side collisions.
            rendered.y +=
                (keeper.y - rendered.y) *
                LOCAL_RECONCILIATION;
        } else {
            const blend =
                Math.min(
                    1,
                    (
                        deltaSeconds *
                        1000
                    ) /
                    INTERPOLATION_MS
                );

            rendered.x +=
                (keeper.x - rendered.x) *
                blend;

            rendered.y +=
                (keeper.y - rendered.y) *
                blend;
        }

        local.renderKeepers.set(
            key,
            rendered
        );

        return rendered;
    }

    function drawWorld(canvas, mission, team, ownAssignmentId, deltaSeconds, controllerView) {
        if (!canvas || !team?.stage || !team.state) return;
        const rect = canvas.getBoundingClientRect();
        const width = Math.max(320, Math.round(rect.width * (root.devicePixelRatio || 1)));
        const height = Math.max(180, Math.round(rect.height * (root.devicePixelRatio || 1)));
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        const ctx = canvas.getContext('2d'); if (!ctx) return;
        const stage = team.stage, state = team.state;
        const active = state.keepers.filter(keeper => !keeper.exited);
        const own = active.find(keeper => Number(keeper.assignment_id) === Number(ownAssignmentId));
        const groupCenter = active.length ? active.reduce((sum, keeper) => sum + keeper.x + keeper.width / 2, 0) / active.length : stage.world.width / 2;
        const focus = controllerView && own ? own.x + own.width / 2 : groupCenter;
        const viewWidth = controllerView ? 720 : Math.min(1200, Math.max(900, stage.world.width * 0.64));
        const cameraX = Math.max(0, Math.min(stage.world.width - viewWidth, focus - viewWidth / 2));
        const scale = Math.min(width / viewWidth, height / stage.world.height);
        const offsetY = (height - stage.world.height * scale) / 2;
        const sx = x => (x - cameraX) * scale;
        const sy = y => offsetY + y * scale;
        ctx.clearRect(0, 0, width, height);
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, '#132342'); gradient.addColorStop(0.7, '#273354'); gradient.addColorStop(1, '#111326');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i < 18; i += 1) ctx.fillRect((i * 137 - cameraX * .08) % width, 20 + (i % 5) * 23, 2, 2);
        stage.hazards.forEach(hazard => { ctx.fillStyle = '#d93f5d'; ctx.fillRect(sx(hazard.x), sy(hazard.y), hazard.width * scale, hazard.height * scale); });
        stage.platforms.forEach(platform => {
            const activePlatform = !platform.controlledBy || state.plates[platform.controlledBy];
            ctx.fillStyle = activePlatform ? '#695d87' : 'rgba(105,93,135,.25)';
            ctx.fillRect(sx(platform.x), sy(platform.y), platform.width * scale, platform.height * scale);
            ctx.fillStyle = activePlatform ? '#8fe3c4' : 'rgba(143,227,196,.2)'; ctx.fillRect(sx(platform.x), sy(platform.y), platform.width * scale, Math.max(3, 5 * scale));
        });
        stage.walls.forEach(wall => { ctx.fillStyle = '#574a70'; ctx.fillRect(sx(wall.x), sy(wall.y), wall.width * scale, wall.height * scale); });
        (stage.flameBarriers || []).forEach(barrier => {
            ctx.fillStyle = 'rgba(255, 179, 71, .24)';
            ctx.fillRect(sx(barrier.x), sy(barrier.y), barrier.width * scale, barrier.height * scale);
            ctx.fillStyle = '#ffd28a';
            ctx.font = `${Math.max(10, 14 * scale)}px sans-serif`;
            ctx.fillText('PASS THE FLAME', sx(barrier.x - 42), sy(barrier.y - 8));
        });
        stage.plates.forEach(plate => {
            ctx.fillStyle = state.plates[plate.id] ? '#65f0a8' : '#8994a9';
            ctx.fillRect(sx(plate.x), sy(plate.y - 5), plate.width * scale, Math.max(5, plate.height * scale));
            ctx.fillStyle = '#fff'; ctx.font = `${Math.max(10, 15 * scale)}px sans-serif`; ctx.fillText(`PLATE ${plate.requiredKeepers}`, sx(plate.x), sy(plate.y - 12));
        });
        stage.gates.forEach(gate => {
            const open = state.latched_switches[gate.latchId] || state.plates[gate.plateId];
            ctx.fillStyle = open ? 'rgba(101,240,168,.2)' : '#f1a340'; ctx.fillRect(sx(gate.x), sy(gate.y), gate.width * scale, gate.height * scale);
            ctx.fillStyle = '#fff'; ctx.font = `${Math.max(10, 16 * scale)}px sans-serif`; ctx.fillText(open ? 'OPEN' : 'GATE', sx(gate.x - 6), sy(gate.y - 8));
        });
        stage.switches.forEach(item => { ctx.fillStyle = state.latched_switches[item.id] ? '#65f0a8' : '#ffcf5c'; ctx.fillRect(sx(item.x), sy(item.y), item.width * scale, item.height * scale); });
        ctx.fillStyle = state.beacon_lit ? '#fff4a8' : '#8794a7'; ctx.fillRect(sx(stage.beacon.x), sy(stage.beacon.y), stage.beacon.width * scale, stage.beacon.height * scale);
        ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.max(11, 18 * scale)}px sans-serif`; ctx.fillText('BEACON', sx(stage.beacon.x - 12), sy(stage.beacon.y - 10));
        ctx.strokeStyle = state.exit_open ? '#6effad' : '#ff637d'; ctx.lineWidth = Math.max(3, 6 * scale); ctx.strokeRect(sx(stage.exit.x), sy(stage.exit.y), stage.exit.width * scale, stage.exit.height * scale);
        ctx.fillStyle = '#fff'; ctx.fillText(state.exit_open ? 'EXIT' : 'LOCKED', sx(stage.exit.x), sy(stage.exit.y - 10));
        state.keepers.forEach(keeper => {
            if (keeper.exited) return;
            const rendered = keeperRenderState(team, keeper, ownAssignmentId, deltaSeconds);
            const x = sx(rendered.x), y = sy(rendered.y), w = keeper.width * scale, h = keeper.height * scale;
            ctx.fillStyle = KEEPER_COLORS[(keeper.slot_number - 1) % KEEPER_COLORS.length];
            ctx.globalAlpha = keeper.disconnected_at_ms !== null ? .45 : 1;
            ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(3, 10 * scale)); ctx.fill();
            ctx.globalAlpha = 1; ctx.fillStyle = '#101426'; ctx.font = `bold ${Math.max(10, 18 * scale)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(`K${keeper.slot_number}`, x + w / 2, y + h * .62); ctx.textAlign = 'start';
        });
        let flameX = state.flame.x, flameY = state.flame.y;
        const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(state.flame.bearer_assignment_id));
        if (bearer) { const rendered = local.renderKeepers.get(`${team.campfire_id}:${bearer.assignment_id}`); if (rendered) { flameX = rendered.x + bearer.width / 2; flameY = rendered.y - 18; } }
        ctx.fillStyle = '#ffb347'; ctx.font = `${Math.max(18, 34 * scale)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('🔥', sx(flameX), sy(flameY)); ctx.textAlign = 'start';
    }

    function animate(timestamp) {
        const deltaSeconds = local.lastFrameAt ? Math.min(.1, (timestamp - local.lastFrameAt) / 1000) : 0;
        local.lastFrameAt = timestamp;
        const mission = currentMission(), own = ownTeam(mission), assignment = local.context?.assignment;
        if (mission && own) drawWorld(byId('campfireCarryFlameControllerCanvas'), mission, own, assignment?.id, deltaSeconds, true);
        mission?.teams?.forEach(team => drawWorld(document.querySelector(`[data-campfire-canvas="${team.campfire_id}"]`), mission, team, null, deltaSeconds, false));
        local.animationFrame = root.requestAnimationFrame(animate);
    }

    function tick() {
        const mission = currentMission(); if (!mission) return;
        renderHost(); renderController(); renderProjector();
        if (mission.phase === 'active' && displayedRemainingMs(mission) <= 0) {
            const key = `${currentRound().id}:${mission.stage_number}`;
            if (local.syncKey !== key) {
                local.syncKey = key;
                send(`${EVENT_PREFIX}sync`, { round_id: currentRound().id }, 'Unable to synchronize stage timer.').catch(() => { local.syncKey = null; });
            }
        }
    }

    function render(context) {
        local.context = context;
        const mission = currentMission();
        if (mission && mission.generated_at_ms !== local.missionGeneratedAtMs) {
            local.missionGeneratedAtMs = mission.generated_at_ms;
            local.missionReceivedAtMs = Date.now();
            if (mission.phase !== 'active') local.syncKey = null;
        }
        renderHost(); renderController(); renderProjector();
        if (!local.timer) local.timer = root.setInterval(tick, 250);
        if (!local.animationFrame && root.requestAnimationFrame) local.animationFrame = root.requestAnimationFrame(animate);
    }

    root.CampfireCarryFlame = Object.freeze({ render });
})(window);
