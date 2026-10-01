'use strict';

(function initializeCarryTheFlame(root) {
    const GAME_KEY = 'mission.carry-the-flame';
    const EVENT_PREFIX = 'challenge:mission02:carry-flame:';
    const INTERPOLATION_MS = 100;
    const LOCAL_RECONCILIATION_MS = 80;
    const PREDICTED_RUN_SPEED = 250;
    const PREDICTED_JUMP_IMPULSE = 960;
    const PREDICTED_GRAVITY = 1800;
    const CONTROLLER_WORLD_VIEW_WIDTH = 720;
    const CONTROLLER_VERTICAL_HEADROOM = 48;
    const CONTROLLER_FLAME_CSS_PX = 30;
    const PROJECTOR_FLAME_CSS_PX = 22;
    const CONTROLLER_BEACON_MIN_WIDTH_CSS_PX = 34;
    const CONTROLLER_BEACON_MIN_HEIGHT_CSS_PX = 54;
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
        avatarImages: new Map(),
        identityCache: new Map(),
        identityVersion: null,
        worldVersion: null,
        held: { left: false, right: false },
        predictedJumpAt: 0,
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
            ['campfireCarryFlameRetry', 'Retry Stage', 'retry-stage'],
            ['campfireCarryFlameNext', 'Next Stage', 'next-stage'],
            ['campfireCarryFlameComplete', 'Complete Mission', 'complete']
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

    function releaseAllControls() {
        setHeldControl('left', false);
        setHeldControl('right', false);
    }

    function protectGameplaySurface(surface) {
        if (!surface || surface.dataset.carryProtected === 'true') return;
        surface.dataset.carryProtected = 'true';
        ['contextmenu', 'selectstart', 'dragstart'].forEach(name => {
            surface.addEventListener(name, event => event.preventDefault());
        });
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

        const release = event => {
            if (event?.pointerId !== undefined && activePointer !== null && event.pointerId !== activePointer) return;
            activePointer = null;
            center.style.translate = '0 0';
            releaseAllControls();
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
            releaseAllControls();
        });

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') releaseAllControls();
        });
        root.addEventListener('pagehide', releaseAllControls);
    }

    function ensureControllerPanel() {
        let panel = byId('campfireCarryFlameController');
        if (panel) return panel;
        const consoleNode = byId('campfireChallengeControllerConsole');
        if (!consoleNode) return null;
        panel = element('section', 'carry-flame-controller');
        panel.id = 'campfireCarryFlameController'; panel.hidden = true;
        const header = element('div', 'carry-flame-controller__header');
        const identity = element('div', 'carry-flame-controller__identity');
        const avatar = element('span', 'carry-flame-avatar carry-flame-avatar--fallback', '?');
        avatar.id = 'campfireCarryFlameAvatar';
        const role = element('strong', 'carry-flame-controller__role', 'ROLE PENDING'); role.id = 'campfireCarryFlameRole';
        const status = element('span', null, 'Waiting for host…'); status.id = 'campfireCarryFlameControllerStatus';
        const help = element('button', 'carry-flame-role-help-button', '?');
        help.id = 'campfireCarryFlameRoleHelpButton'; help.type = 'button';
        help.setAttribute('aria-label', 'Open role help'); help.setAttribute('aria-expanded', 'false'); help.setAttribute('aria-controls', 'campfireCarryFlameRoleHelp');
        identity.append(avatar, role);
        header.append(identity, status, help);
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
        const roleHelp = element('div', 'carry-flame-role-help');
        roleHelp.id = 'campfireCarryFlameRoleHelp'; roleHelp.hidden = true;
        roleHelp.setAttribute('role', 'dialog'); roleHelp.setAttribute('aria-modal', 'false'); roleHelp.setAttribute('aria-labelledby', 'campfireCarryFlameRoleHelpTitle');
        const roleHelpTitle = element('h3', null, 'YOUR ROLE'); roleHelpTitle.id = 'campfireCarryFlameRoleHelpTitle';
        const roleHelpBody = element('div', 'carry-flame-role-help__body'); roleHelpBody.id = 'campfireCarryFlameRoleHelpBody';
        const roleHelpClose = element('button', 'btn btn-primary btn-sm', 'Close'); roleHelpClose.id = 'campfireCarryFlameRoleHelpClose'; roleHelpClose.type = 'button';
        roleHelp.append(roleHelpTitle, roleHelpBody, roleHelpClose);
        help.addEventListener('click', () => {
            const opening = roleHelp.hidden;

            roleHelp.hidden = !opening;

            help.setAttribute(
                'aria-expanded',
                String(opening)
            );

            panel.classList.toggle(
                'carry-role-help-open',
                opening
            );

            releaseAllControls();

            if (opening) {
                roleHelpClose.focus();
            }
        });
        roleHelpClose.addEventListener('click', () => {
            roleHelp.hidden = true;

            help.setAttribute(
                'aria-expanded',
                'false'
            );

            panel.classList.remove(
                'carry-role-help-open'
            );

            releaseAllControls();

            help.focus();
        });
        viewport.append(canvas, prompt, tutorial, roleHelp);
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
        const roleAction = roundButton('USE ROLE', 'carry-flame-role-action', 'Use current role ability'); roleAction.id = 'campfireCarryFlameRoleAction'; roleAction.hidden = true;
        roleAction.addEventListener('click', () => sendRoleAction(roleAction.dataset.roleAction));
        actions.append(jump, pass, roleAction);
        controls.append(dpad, actions);
        const quickSignals = element('div', 'carry-flame-quick-signals');
        ['Need Anchor!', 'Need Pathfinder!', 'Need Gatekeeper!', 'Need Relay!', 'Bring the Flame!', 'Ready here!'].forEach(signal => {
            const button = element('button', 'btn btn-outline btn-xs', signal); button.type = 'button';
            button.addEventListener('click', () => sendQuickSignal(signal)); quickSignals.appendChild(button);
        });
        protectGameplaySurface(viewport);
        protectGameplaySurface(controls);
        panel.append(header, viewport, controls, quickSignals);
        consoleNode.appendChild(panel);
        return panel;
    }

    function ensureProjectorPanel() {
        let panel = byId('campfireCarryFlameProjector');
        if (panel) return panel;
        const stage = document.querySelector('.campfire-projector-stage');
        if (!stage) return null;
        panel = element('section', 'carry-flame-projector'); panel.id = 'campfireCarryFlameProjector'; panel.hidden = true;
        const declaration = element('div', 'carry-flame-projector__declaration', 'Together, we carry the light of Christ.');
        const hud = element('div', 'carry-flame-projector__hud');
        hud.append(element('strong', null, 'Campfires Lit: 0 / 2'), element('span', null, 'Help everyone carry the Flame.'));
        hud.firstChild.id = 'campfireCarryFlameProjectorLit';
        hud.lastChild.id = 'campfireCarryFlameProjectorFormation';
        const viewport = element('div', 'carry-flame-viewport carry-flame-viewport--shared-projector');
        const canvas = element('canvas', 'carry-flame-canvas');
        canvas.id = 'campfireCarryFlameProjectorCanvas';
        canvas.setAttribute('aria-label', 'Shared Carry the Flame world showing every Campfire and Keeper');
        const prompt = element('div', 'carry-flame-prompt', 'Help everyone carry the Flame.');
        prompt.id = 'campfireCarryFlameProjectorPrompt';
        viewport.append(canvas, prompt);
        const summary = element('div', 'carry-flame-contribution-summary');
        summary.id = 'campfireCarryFlameContributionSummary';
        panel.append(declaration, hud, viewport, summary);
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
        return Boolean(
            mission?.phase === 'active' &&
            round?.status === 'active' &&
            local.context?.assignment &&
            local.context?.leasePayload
        );
    }

    function controllerUnavailableMessage() {
        const mission = currentMission(), round = currentRound();
        if (!local.context?.assignment) return 'Claim a Keeper controller to play.';
        if (!local.context?.leasePayload) return 'This device needs an active Keeper controller lease.';
        if (mission?.timer?.paused || round?.status === 'paused') return 'Stage paused. Waiting for the host to resume.';
        if (mission?.phase === 'prepared') return 'Waiting for the host to start the stage.';
        if (mission?.can_retry_stage) return 'Time is up. Waiting for the host to retry the stage.';
        if (mission?.phase === 'resolved') return mission?.can_complete_round
            ? 'Stage complete. Waiting for the host to complete the Mission.'
            : 'Stage complete. Waiting for the host to choose Next Stage.';
        if (mission?.phase === 'mission-complete') return 'Mission complete. Together, we carried the Flame.';
        return 'Waiting for an active Keeper controller.';
    }

    async function sendControllerInput(control, pressed) {
        if (!controllerAvailable()) {
            if (pressed) feedback(controllerUnavailableMessage(), 'error');
            return;
        }
        const round = currentRound(), mission = currentMission();
        if (control === 'jump' && pressed) local.predictedJumpAt = performance.now();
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
        if (!controllerAvailable()) {
            feedback(controllerUnavailableMessage(), 'error');
            return;
        }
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

    async function sendRoleAction(action) {
        if (!controllerAvailable()) {
            feedback(controllerUnavailableMessage(), 'error');
            return;
        }
        const round = currentRound(), mission = currentMission();
        try {
            const response = await send(`${EVENT_PREFIX}role-action`, {
                round_id: round.id, stage_number: mission.stage_number,
                command_id: commandId(), command_sequence: nextSequence(), action,
                ...local.context.leasePayload
            }, 'Unable to use this role ability.');
            feedback(response.accepted ? 'Role ability used.' : String(response.reason || 'Role ability unavailable').replaceAll('-', ' '), response.accepted ? 'success' : 'error');
        } catch (error) { feedback(error.message, 'error'); }
    }

    async function sendQuickSignal(signal) {
        const round = currentRound();
        if (!round || !local.context?.leasePayload) return;
        try {
            await send(`${EVENT_PREFIX}quick-signal`, {
                round_id: round.id, signal, ...local.context.leasePayload
            }, 'Unable to send quick request.');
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
            campfireCarryFlameRetry: Boolean(mission?.can_retry_stage),
            campfireCarryFlameNext: Boolean(mission?.can_next_stage),
            campfireCarryFlameComplete: Boolean(mission?.can_complete_round)
        };
        Object.entries(definitions).forEach(([id, visible]) => {
            const button = byId(id); button.hidden = !visible; button.disabled = local.hostBusy || !local.context?.connected;
        });
        byId('campfireCarryFlameHostStatus').textContent = mission
            ? `Stage ${mission.stage_number}/${mission.stage_total} · ${mission.stage.title} · ${timerText(mission)} · ${mission.phase}`
            : 'Prepare the Mission when Campfires are ready';
        const teamsNode = byId('campfireCarryFlameHostTeams'); teamsNode.replaceChildren();
        (mission?.teams || []).forEach(team => {
            const card = element('article', 'carry-flame-host-team');
            card.append(element('strong', null, team.name || 'Campfire'), element('span', null, `${team.controller_count} Keepers · ${team.ready ? 'Ready' : 'Needs 3–5'} · ${team.completed ? 'Beacon lit' : `${team.retry_count} falls`}${team.stage_score ? ` · ${team.stage_score} trial points` : ''}${team.helper_unlocked ? ' · Helping path open' : ''}`));
            if (mission.phase === 'active' && !team.completed) {
                const reset = element('button', 'btn btn-outline btn-sm', 'Reset Team Stage'); reset.type = 'button'; reset.disabled = local.hostBusy;
                reset.addEventListener('click', () => resetCampfire(team)); card.appendChild(reset);
            }
            teamsNode.appendChild(card);
        });
        if (mission?.results?.length) {
            const board = element('section', 'carry-flame-competitive-results');
            board.appendChild(element('strong', null, mission.competitive_leaderboard_frozen ? 'Campfire Trials — Final Results' : 'Campfire Trials Leaderboard'));
            mission.results.forEach(item => board.appendChild(element('p', null, `${item.rank}. ${item.name} · ${item.total_score} points · ${item.total_retries} retries`)));
            teamsNode.appendChild(board);
        }
    }


    /*
     * V16 — PLAYER-FACING IDENTITY COPY
     *
     * Authoritative mission state may keep using
     * K1 / K2 / K3 internally.
     *
     * Only controller-facing copy is translated:
     *
     * own keeper  -> You
     * teammate    -> first name
     */
    function keeperFirstName(identity) {
        const value =
            String(
                identity?.name || ''
            ).trim();

        if (
            !value ||
            /^Keeper\s+\d+$/i.test(value)
        ) {
            return '';
        }

        return (
            value.split(/\s+/)[0] ||
            ''
        );
    }

    function keeperIdentityForSlot(
        team,
        slotNumber
    ) {
        const slot =
            Number(slotNumber);

        const keeper =
            team?.state?.keepers?.find(
                item =>
                    Number(
                        item.slot_number
                    ) === slot
            );

        if (keeper) {
            const direct =
                local.identityCache.get(
                    String(
                        keeper.assignment_id
                    )
                );

            if (direct) {
                return {
                    keeper,
                    identity: direct
                };
            }
        }

        const fallback =
            Array.from(
                local.identityCache.values()
            ).find(
                identity =>
                    Number(
                        identity.campfire_id
                    ) ===
                        Number(
                            team?.campfire_id
                        ) &&
                    Number(
                        identity.keeper_number
                    ) === slot
            );

        return {
            keeper,
            identity: fallback || null
        };
    }

    function keeperPlayerFacingName(
        team,
        slotNumber,
        ownAssignmentId
    ) {
        const resolved =
            keeperIdentityForSlot(
                team,
                slotNumber
            );

        const assignmentId =
            Number(
                resolved.keeper
                    ?.assignment_id ??
                resolved.identity
                    ?.assignment_id ??
                0
            );

        if (
            assignmentId &&
            assignmentId ===
                Number(
                    ownAssignmentId
                )
        ) {
            return 'You';
        }

        const firstName =
            keeperFirstName(
                resolved.identity
            );

        return (
            firstName ||
            `K${Number(slotNumber)}`
        );
    }

    function humanizeKeeperReferenceMessage(
        value,
        team,
        ownAssignmentId
    ) {
        let text =
            String(
                value || ''
            );

        text =
            text.replace(
                /\bK(\d+)\b/g,
                (
                    _match,
                    slotNumber
                ) =>
                    keeperPlayerFacingName(
                        team,
                        Number(slotNumber),
                        ownAssignmentId
                    )
            );

        /*
         * Grammar corrections created only when
         * the local keeper becomes "You".
         */
        text =
            text
                .replace(
                    /\bYou now carries\b/g,
                    'You now carry'
                )
                .replace(
                    /\bYou carries\b/g,
                    'You carry'
                )
                .replace(
                    /\bYou has\b/g,
                    'You have'
                )
                .replace(
                    /\bYou is\b/g,
                    'You are'
                )
                .replace(
                    /\bYou was\b/g,
                    'You were'
                )
                .replace(
                    /\bYou does\b/g,
                    'You do'
                )
                .replace(
                    /\bYou helps\b/g,
                    'You help'
                );

        return text;
    }

    function renderController() {
        const panel = ensureControllerPanel(); if (!panel) return;
        const mission = currentMission(), assignment = local.context?.assignment, team = ownTeam(mission);
        panel.hidden = !isCarryRound(); if (panel.hidden) return;
        const keeper = team?.state?.keepers?.find(item => Number(item.assignment_id) === Number(assignment?.id));
        const bearer = Boolean(keeper && mission?.world?.state?.flames?.some(flame =>
            Number(flame.bearer_assignment_id) === Number(keeper.assignment_id)));
        const assignedRoles = (keeper?.roles || []).map(roleId => mission?.roles?.find(item => item.id === roleId)).filter(Boolean);
        const roleNames = assignedRoles.map(item => item.name).join(' + ');
        const identity = keeper && local.identityCache.get(String(keeper.assignment_id));
        const role = byId('campfireCarryFlameRole'); role.textContent = keeper
            ? `YOU · K${keeper.slot_number} · ${roleNames || 'ROLE PENDING'}${bearer ? ' · 🔥 FLAME BEARER (carrying)' : ''}`
            : 'ROLE PENDING · Claim a controller to receive your role';
        role.style.setProperty('--keeper-color', team?.theme?.primary || KEEPER_COLORS[0]);
        role.classList.toggle('is-bearer', bearer);
        const avatar = byId('campfireCarryFlameAvatar');
        if (avatar) {
            avatar.textContent = identity?.initials || '?';
            avatar.style.setProperty('--team-color', team?.theme?.primary || KEEPER_COLORS[0]);
            avatar.title = identity?.name || 'Keeper';
            avatarImage(identity?.profile_picture);
            const image = local.avatarImages.get(identity?.profile_picture)?.image;
            avatar.style.backgroundImage = image?.complete && image.naturalWidth ? `url("${identity.profile_picture.replaceAll('"', '%22')}")` : '';
            avatar.classList.toggle('carry-flame-avatar--fallback', !avatar.style.backgroundImage);
        }
        byId('campfireCarryFlameControllerStatus').textContent = mission
            ? `${team?.name || 'Campfire'} · ${mission.stage.title} · ${timerText(mission)}`
            : 'Waiting for host…';
        const rawTeamMessage =
            String(
                team?.state?.message ||
                ''
            ).trim();

        const ownCampfireCompletionPrefix =
            team?.name
                ? `${team.name} HAS LIT THEIR FLAME!`
                : '';

        const controllerPromptMessage =
            rawTeamMessage &&
            ownCampfireCompletionPrefix &&
            rawTeamMessage.startsWith(
                ownCampfireCompletionPrefix
            )
                ? 'YOUR CAMPFIRE HAS LIT ITS FLAME! Your path is now open to help others.'
                : rawTeamMessage;

        const playerFacingPrompt =
            humanizeKeeperReferenceMessage(
                controllerPromptMessage,
                team,
                assignment?.id
            );

        byId(
            'campfireCarryFlamePrompt'
        ).textContent =
            playerFacingPrompt ||
            (
                mission?.phase === 'prepared'
                    ? 'Waiting for host…'
                    : 'Work together.'
            );
        const roleHelpBody = byId('campfireCarryFlameRoleHelpBody');
        if (roleHelpBody) {
            roleHelpBody.replaceChildren();
            assignedRoles.forEach(item => {
                const section = element('section');
                section.append(
                    element('h4', null, item.name),
                    element('p', null, `Ability: ${item.ability}`),
                    element('p', null, `Your task: ${item.task}`),
                    element('p', null, `You need: ${item.depends_on}`),
                    element('p', null, `You help: ${item.helps}`),
                    element('p', null, `Special control: ${item.action}`)
                );
                roleHelpBody.appendChild(section);
            });
        }
        const tutorial = byId('campfireCarryFlameTutorial');
        tutorial.hidden = mission?.phase !== 'prepared';
        if (mission?.phase === 'prepared') {
            const paragraphs = tutorial.querySelectorAll('p');
            tutorial.querySelector('h3').textContent = `STAGE ${mission.stage_number} · ${mission.stage.title}`;
            if (paragraphs[0]) paragraphs[0].textContent = `Mission: ${mission.stage.mission_goal || mission.stage.purpose}`;
            if (paragraphs[1]) paragraphs[1].textContent = `Success: ${mission.stage.success_condition || 'Complete the shared objective.'}`;
            if (paragraphs[2]) paragraphs[2].textContent = assignedRoles.length
                ? `Your role${assignedRoles.length > 1 ? 's' : ''}: ${assignedRoles.map(item => `${item.name} — ${item.ability} You need ${item.depends_on} You help ${item.helps} Control: ${item.action}.`).join(' ')}`
                : 'Claim a Keeper controller to receive your role briefing.';
        }
        const enabled = controllerAvailable();
        panel.querySelectorAll('[data-carry-input]').forEach(button => { button.disabled = !enabled; });
        const pass = byId('campfireCarryFlamePass');
        pass.hidden = !Boolean(bearer && keeper.pass_eligible_assignment_id && enabled);
        pass.disabled = !enabled;
        const actionButton = byId('campfireCarryFlameRoleAction');
        const actionable = assignedRoles.find(item => ['pathfinder', 'gatekeeper', 'anchor', 'relay'].includes(item.id));
        if (actionButton) {
            actionButton.hidden = !Boolean(actionable);
            actionButton.disabled = !enabled;
            actionButton.dataset.roleAction = actionable?.id === 'pathfinder' ? 'reveal'
                : actionable?.id === 'gatekeeper' ? 'operate'
                    : actionable?.id === 'anchor' ? 'anchor' : 'relay';
            actionButton.textContent = actionable ? actionable.action.toUpperCase() : 'USE ROLE';
            actionButton.setAttribute('aria-label', actionable ? `Use ${actionable.name} ability: ${actionable.action}` : 'Use current role ability');
        }
    }

    function renderProjector() {
        const panel = ensureProjectorPanel(); if (!panel) return;
        const mission = currentMission(); panel.hidden = !mission; if (!mission) return;
        const gameLabel = byId('campfireChallengeProjectorGame'); if (gameLabel) gameLabel.textContent = `Carry the Flame · Stage ${mission.stage_number}: ${mission.stage.title}`;
        const projectorTimer = byId('campfireChallengeProjectorTimer'); if (projectorTimer) projectorTimer.textContent = timerText(mission);
        const status = byId('campfireChallengeProjectorStatus');
        if (status) status.textContent = mission.phase === 'mission-complete'
            ? 'MISSION COMPLETE · Together, we carried the Flame.'
            : ['all-campfires-lit', 'all-flames-delivered'].includes(mission.outcome)
                ? 'Together, we carried the Flame.'
                : mission.can_retry_stage ? 'TIME UP · Waiting for host to retry'
                : mission.phase === 'resolved' ? 'Stage Resolved' : mission.phase === 'prepared' ? 'READY · Waiting for host…' : 'Help everyone carry the Flame';
        const lit = byId('campfireCarryFlameProjectorLit');
        if (lit) lit.textContent = mission.stage_number >= 6
            ? `Flames Delivered: ${mission.flames_delivered || 0} / ${mission.flames_required || mission.campfires_total || 0}`
            : `Campfires Lit: ${mission.campfires_lit || 0} / ${mission.campfires_total || mission.teams.length}`;
        const formation = byId('campfireCarryFlameProjectorFormation');
        if (formation) formation.textContent = mission.transition?.message || (mission.outcome === 'all-flames-delivered'
            ? (mission.stage_number === 10 ? 'KEEP THE FIRE BURNING · Carry the light beyond the game.' : 'TOGETHER, WE CARRIED THE FLAME')
            : mission.outcome === 'all-campfires-lit'
                ? 'ALL CAMPFIRES HAVE LIT THEIR FLAMES'
            : mission.teams.some(team => team.helper_unlocked)
                ? `${mission.teams.filter(team => team.helper_unlocked).map(team => team.name).join(' & ')} can now help others. · ${mission.formation?.help_scripture_reference || ''}`
                : `${mission.formation?.encouragement || 'Help everyone carry the Flame.'} · ${mission.formation?.scripture_reference || ''}`);
        const prompt = byId('campfireCarryFlameProjectorPrompt');
        if (prompt) prompt.textContent = mission.world?.state?.message || (mission.phase === 'prepared' ? 'READY · Waiting for host…' : 'Help everyone carry the Flame.');
        const summary = byId('campfireCarryFlameContributionSummary');
        if (summary) {
            summary.replaceChildren();
            if (mission.phase === 'mission-complete' && mission.mission_completion?.cooperation_highlights?.length) {
                summary.appendChild(element('h3', null, 'How We Carried the Flame'));
                mission.mission_completion.cooperation_highlights.forEach(item => {
                    summary.appendChild(element('p', null, `${item.label} · K${item.keeper_number || '?'} ${item.name}`));
                });
            } else if (mission.phase === 'resolved' && mission.contributions?.length) {
                summary.appendChild(element('h3', null, 'How We Helped'));
                mission.contributions.filter(item => item.total_meaningful_contributions > 0).forEach(item => {
                    const labels = [];
                    if (item.flame_handoffs) labels.push(`${item.flame_handoffs} Flame handoff${item.flame_handoffs === 1 ? '' : 's'}`);
                    if (item.stack_assists) labels.push(`${item.stack_assists} foundation assist${item.stack_assists === 1 ? '' : 's'}`);
                    if (item.cross_campfire_assists) labels.push(`${item.cross_campfire_assists} cross-Campfire help`);
                    if (item.beacon_contributions) labels.push('Beacon contribution');
                    summary.appendChild(element('p', null, `K${item.keeper_number} ${item.name} · ${labels.join(' · ')}`));
                });
            }
        }
    }

    function safeAvatarUrl(value) {
        const source = typeof value === 'string' ? value.trim() : '';
        if (!source || source.startsWith('//')) return '';

        if (source.startsWith('data:image/')) {
            if (source.length > 1500000) return '';
            return /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(source)
                ? source
                : '';
        }

        if (source.length > 4096) return '';

        try {
            const parsed = new URL(source, root.location.origin);
            return ['http:', 'https:'].includes(parsed.protocol)
                ? parsed.href
                : '';
        } catch {
            return '';
        }
    }

    function avatarImage(source) {
        const url = safeAvatarUrl(source);
        if (!url) return null;
        if (!local.avatarImages.has(source)) {
            const image = new Image();
            const record = { image, failed: false };
            image.decoding = 'async';
            image.addEventListener('error', () => { record.failed = true; });
            image.src = url;
            local.avatarImages.set(source, record);
        }
        const record = local.avatarImages.get(source);
        return record.failed ? null : record.image;
    }

    function initialsForName(value) {
        const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return '?';
        return parts.slice(0, 2).map(part => part[0] || '').join('').toUpperCase();
    }

    function refreshIdentityCache(mission) {
        if (!mission) return;

        const controllers =
            Array.isArray(
                local.context?.snapshot?.controllers
            )
                ? local.context.snapshot.controllers
                : [];

        /*
         * The 10 Hz Carry physics snapshots deliberately strip
         * name/profile_picture/campfire_name to keep the realtime
         * payload light.
         *
         * Never rebuild identityCache from one of those dynamic-only
         * snapshots. Doing so replaces real member identity with
         * "Keeper 1", "Keeper 2", etc. and can hide profile photos.
         */
        const hasStaticIdentityPayload =
            controllers.length > 0 &&
            controllers.every(
                controller =>
                    Object.prototype.hasOwnProperty.call(
                        controller,
                        'name'
                    )
            );

        if (!hasStaticIdentityPayload) return;

        const normalized =
            controllers.map(controller => {
                const name =
                    String(
                        controller.name || ''
                    ).trim() ||
                    `Keeper ${Number(
                        controller.slot_number || 0
                    )}`;

                const profilePicture =
                    safeAvatarUrl(
                        controller.profile_picture
                    )
                        ? controller.profile_picture
                        : null;

                return {
                    assignment_id:
                        Number(controller.id),

                    youth_id:
                        Number(controller.youth_id),

                    campfire_id:
                        Number(controller.campfire_id),

                    keeper_number:
                        Number(controller.slot_number),

                    name,

                    initials:
                        initialsForName(name),

                    profile_picture:
                        profilePicture
                };
            });

        /*
         * The identity version may legitimately stay the same between
         * a lightweight snapshot and the next full snapshot.
         * Only short-circuit when the already-cached static identity is
         * actually complete and identical.
         */
        const sameVersionComplete =
            mission.identity_version ===
                local.identityVersion &&
            normalized.length ===
                local.identityCache.size &&
            normalized.every(identity => {
                const cached =
                    local.identityCache.get(
                        String(
                            identity.assignment_id
                        )
                    );

                return Boolean(
                    cached &&
                    cached.name ===
                        identity.name &&
                    cached.profile_picture ===
                        identity.profile_picture &&
                    Number(
                        cached.keeper_number
                    ) ===
                        Number(
                            identity.keeper_number
                        )
                );
            });

        if (sameVersionComplete) return;

        const next = new Map();
        const activeSources = new Set();

        for (const identity of normalized) {
            next.set(
                String(identity.assignment_id),
                identity
            );

            if (identity.profile_picture) {
                activeSources.add(
                    identity.profile_picture
                );

                avatarImage(
                    identity.profile_picture
                );
            }
        }

        for (
            const source
            of local.avatarImages.keys()
        ) {
            if (!activeSources.has(source)) {
                local.avatarImages.delete(
                    source
                );
            }
        }

        local.identityCache = next;
        local.identityVersion =
            mission.identity_version;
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

            if (local.predictedJumpAt && rendered.jumpToken !== local.predictedJumpAt) {
                rendered.jumpToken = local.predictedJumpAt;
                rendered.predictedVy = -PREDICTED_JUMP_IMPULSE;
            }
            if (Number.isFinite(rendered.predictedVy)) {
                rendered.y += rendered.predictedVy * deltaSeconds;
                rendered.predictedVy += PREDICTED_GRAVITY * deltaSeconds;
                if (rendered.predictedVy > 250 || Math.abs(keeper.y - rendered.y) < 8) rendered.predictedVy = null;
            }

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
                    Math.min(
                        1,
                        (deltaSeconds * 1000) /
                        LOCAL_RECONCILIATION_MS
                    );
            }

            // Vertical physics remains authoritative. Smooth each new server
            // jump/fall position rather than inventing client-side collisions.
            rendered.y +=
                (keeper.y - rendered.y) *
                Math.min(
                    1,
                    (deltaSeconds * 1000) /
                    LOCAL_RECONCILIATION_MS
                );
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

    function reconcileRenderedKeeperPositions(
        keepers,
        renderedByAssignment
    ) {
        const active = keepers.filter(keeper => !keeper.exited);

        for (let pass = 0; pass < 2; pass += 1) {
            for (let leftIndex = 0; leftIndex < active.length; leftIndex += 1) {
                for (let rightIndex = leftIndex + 1; rightIndex < active.length; rightIndex += 1) {
                    const first = active[leftIndex];
                    const second = active[rightIndex];
                    const firstRendered = renderedByAssignment.get(String(first.assignment_id));
                    const secondRendered = renderedByAssignment.get(String(second.assignment_id));
                    if (!firstRendered || !secondRendered) continue;

                    const renderOverlapX =
                        firstRendered.x < secondRendered.x + second.width &&
                        firstRendered.x + first.width > secondRendered.x;
                    const renderOverlapY =
                        firstRendered.y < secondRendered.y + second.height &&
                        firstRendered.y + first.height > secondRendered.y;
                    if (!renderOverlapX || !renderOverlapY) continue;

                    const authoritativeVerticalOverlap =
                        first.y < second.y + second.height &&
                        first.y + first.height > second.y;

                    if (!authoritativeVerticalOverlap) {
                        const upper = first.y <= second.y ? first : second;
                        const lower = upper === first ? second : first;
                        const upperRendered = upper === first ? firstRendered : secondRendered;
                        const lowerRendered = lower === first ? firstRendered : secondRendered;
                        upperRendered.y = Math.min(
                            upperRendered.y,
                            lowerRendered.y - upper.height
                        );
                        continue;
                    }

                    const authoritativeLeft =
                        first.x < second.x ||
                        (
                            first.x === second.x &&
                            first.assignment_id < second.assignment_id
                        )
                            ? first
                            : second;
                    const authoritativeRight =
                        authoritativeLeft === first ? second : first;
                    const leftRendered = authoritativeLeft === first
                        ? firstRendered
                        : secondRendered;
                    const rightRendered = authoritativeRight === first
                        ? firstRendered
                        : secondRendered;
                    rightRendered.x = Math.max(
                        rightRendered.x,
                        leftRendered.x + authoritativeLeft.width
                    );
                }
            }
        }
    }

    function reconcileRenderedKeeperBodies(
        team,
        keepers
    ) {
        const renderedByAssignment =
            new Map(
                keepers.map(keeper => [
                    String(keeper.assignment_id),
                    local.renderKeepers.get(
                        `${team.campfire_id}:${keeper.assignment_id}`
                    )
                ])
            );

        reconcileRenderedKeeperPositions(
            keepers,
            renderedByAssignment
        );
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
        const viewHeight = stage.world.height + (controllerView ? CONTROLLER_VERTICAL_HEADROOM : 0);
        const scale = Math.min(width / viewWidth, height / viewHeight);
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
        state.keepers.filter(keeper => !keeper.exited).forEach(keeper => {
            keeperRenderState(team, keeper, ownAssignmentId, deltaSeconds);
        });
        reconcileRenderedKeeperBodies(team, state.keepers);
        state.keepers.forEach(keeper => {
            if (keeper.exited) return;
            const rendered = local.renderKeepers.get(`${team.campfire_id}:${keeper.assignment_id}`);
            const x = sx(rendered.x), y = sy(rendered.y), w = keeper.width * scale, h = keeper.height * scale;
            ctx.fillStyle = KEEPER_COLORS[(keeper.slot_number - 1) % KEEPER_COLORS.length];
            ctx.globalAlpha = keeper.disconnected_at_ms !== null ? .45 : 1;
            ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(3, 10 * scale)); ctx.fill();
            ctx.globalAlpha = 1; ctx.fillStyle = '#101426'; ctx.font = `bold ${Math.max(10, 18 * scale)}px sans-serif`; ctx.textAlign = 'center'; if (!controllerView) { ctx.fillText(`K${keeper.slot_number}`, x + w / 2, y + h * .62); } ctx.textAlign = 'start';
        });
        let flameX = state.flame.x, flameY = state.flame.y;
        const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(state.flame.bearer_assignment_id));
        if (bearer) { const rendered = local.renderKeepers.get(`${team.campfire_id}:${bearer.assignment_id}`); if (rendered) { flameX = rendered.x + bearer.width / 2; flameY = rendered.y - 26; } }
        ctx.fillStyle = '#ffb347'; ctx.font = `${Math.max(18, 34 * scale)}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('🔥', sx(flameX), sy(flameY)); ctx.textAlign = 'start';
    }

    function drawSharedWorld(canvas, mission, ownAssignmentId, deltaSeconds, controllerView) {
        const stage = mission?.world?.stage;
        const state = mission?.world?.state;
        if (!canvas || !stage || !state) return;
        const rect = canvas.getBoundingClientRect();
        const ratio = root.devicePixelRatio || 1;
        const width = Math.max(320, Math.round(rect.width * ratio));
        const height = Math.max(180, Math.round(rect.height * ratio));
        if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const own = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(ownAssignmentId));
        const viewHeight =
            stage.world.height +
            (
                controllerView
                    ? CONTROLLER_VERTICAL_HEADROOM
                    : 0
            );

        /*
         * Wide landscape phones previously kept the fixed
         * 720-world-unit camera width. Height then became the
         * limiting scale, leaving a large unused area to the
         * right of the world.
         *
         * Match the controller camera width to the actual screen
         * aspect ratio while preserving world geometry and a
         * minimum 720-unit gameplay view.
         */
        const aspectMatchedControllerWidth =
            height > 0
                ? viewHeight *
                    (width / height)
                : CONTROLLER_WORLD_VIEW_WIDTH;

        const viewWidth =
            controllerView
                ? Math.min(
                    stage.world.width,
                    Math.max(
                        CONTROLLER_WORLD_VIEW_WIDTH,
                        aspectMatchedControllerWidth
                    )
                )
                : stage.world.width;

        const focus =
            own
                ? own.x + own.width / 2
                : stage.world.width / 2;

        const cameraX =
            controllerView
                ? Math.max(
                    0,
                    Math.min(
                        stage.world.width -
                            viewWidth,
                        focus -
                            viewWidth / 2
                    )
                )
                : 0;

        const scale =
            Math.min(
                width / viewWidth,
                height / viewHeight
            );

        const usedWorldWidth =
            viewWidth * scale;

        const offsetX =
            controllerView
                ? Math.max(
                    0,
                    (
                        width -
                        usedWorldWidth
                    ) / 2
                )
                : 0;

        const offsetY =
            (
                height -
                stage.world.height *
                    scale
            ) / 2;

        const sx =
            x =>
                offsetX +
                (
                    x -
                    cameraX
                ) *
                    scale;

        const sy =
            y =>
                offsetY +
                y * scale;
        ctx.clearRect(0, 0, width, height);
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, '#10213c'); gradient.addColorStop(.72, '#293451'); gradient.addColorStop(1, '#101426');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
        if (stage.mode === 'shared-unity') {
            ctx.fillStyle = 'rgba(255,173,50,.08)';
            ctx.fillRect(0, 0, width, height);
            stage.teams.forEach((team, index) => {
                ctx.fillStyle = team.theme.accent;
                ctx.font = `900 ${Math.max(11 * ratio, 20 * scale)}px sans-serif`;
                ctx.textAlign = 'start';
                ctx.fillText(`${team.theme.symbol} ${team.name.toUpperCase()}`, (18 + index * 150) * ratio, 28 * ratio);
            });
        } else {
            stage.teams.forEach(team => {
                ctx.fillStyle = `${team.theme.primary}14`;
                ctx.fillRect(sx(team.offset_x), 0, team.width * scale, height);
                ctx.fillStyle = team.theme.accent;
                ctx.font = `900 ${Math.max(11, 28 * scale)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(`${team.theme.symbol} ${team.name.toUpperCase()}`, sx(team.offset_x + team.width / 2), sy(75));
            });
        }
        stage.platforms.forEach(platform => {
            const team = stage.teams.find(item => Number(item.campfire_id) === Number(platform.campfire_id));
            const enabled = !platform.controlledBy || state.plates[platform.controlledBy] || state.latched_switches[platform.latchId];
            ctx.fillStyle = enabled ? '#625a7f' : 'rgba(98,90,127,.25)';
            ctx.fillRect(sx(platform.x), sy(platform.y), platform.width * scale, platform.height * scale);
            ctx.fillStyle = enabled ? (team?.theme?.primary || stage.golden_unity_theme?.primary || '#8fe3c4') : 'rgba(143,227,196,.2)';
            ctx.fillRect(sx(platform.x), sy(platform.y), platform.width * scale, Math.max(3, 5 * scale));
        });
        (stage.walls || []).forEach(wall => {
            ctx.fillStyle = '#574a70';
            ctx.fillRect(sx(wall.x), sy(wall.y), wall.width * scale, wall.height * scale);
        });
        (stage.hazards || []).forEach(hazard => {
            ctx.fillStyle = '#d93f5d';
            ctx.fillRect(sx(hazard.x), sy(hazard.y), hazard.width * scale, hazard.height * scale);
        });
        (stage.plates || []).forEach(plate => {
            ctx.fillStyle = state.plates[plate.id] ? '#65f0a8' : '#8994a9';
            ctx.fillRect(sx(plate.x), sy(plate.y - 5), plate.width * scale, Math.max(5, plate.height * scale));
        });
        (stage.gates || []).forEach(gate => {
            const open = state.plates[gate.plateId] || state.latched_switches[gate.latchId];
            ctx.fillStyle = open ? 'rgba(101,240,168,.18)' : '#f1a340';
            ctx.fillRect(sx(gate.x), sy(gate.y), gate.width * scale, gate.height * scale);
        });
        (stage.switches || []).forEach(item => {
            ctx.fillStyle = state.latched_switches[item.id] ? '#65f0a8' : '#ffcf5c';
            ctx.fillRect(sx(item.x), sy(item.y), item.width * scale, item.height * scale);
        });
        stage.boundaries.forEach(boundary => {
            const open = state.objectives.some(objective => objective.completed);
            ctx.fillStyle = open ? 'rgba(255,255,255,.08)' : 'rgba(255,210,138,.38)';
            ctx.fillRect(sx(boundary.x), sy(boundary.y), boundary.width * scale, boundary.height * scale);
            ctx.fillStyle = '#fff1ca'; ctx.font = `800 ${Math.max(9, 16 * scale)}px sans-serif`; ctx.textAlign = 'center';
            ctx.fillText(open ? 'HELPING PATH OPEN' : 'LIGHT YOUR BEACON FIRST', sx(boundary.x + boundary.width / 2), sy(180));
        });
        state.objectives.forEach(objective => {
            const theme = stage.teams.find(team => Number(team.campfire_id) === Number(objective.campfire_id))?.theme;
            ctx.fillStyle = objective.beacon_lit ? theme?.accent || '#fff4a8' : '#7f8ba0';

            const logicalBeaconWidth =
                objective.beacon.width * scale;
            const logicalBeaconHeight =
                objective.beacon.height * scale;

            const beaconWidth = controllerView
                ? Math.max(
                    logicalBeaconWidth,
                    CONTROLLER_BEACON_MIN_WIDTH_CSS_PX * ratio
                )
                : logicalBeaconWidth;

            const beaconHeight = controllerView
                ? Math.max(
                    logicalBeaconHeight,
                    CONTROLLER_BEACON_MIN_HEIGHT_CSS_PX * ratio
                )
                : logicalBeaconHeight;

            const beaconCenterX =
                sx(
                    objective.beacon.x +
                    objective.beacon.width / 2
                );

            const beaconBottomY =
                sy(
                    objective.beacon.y +
                    objective.beacon.height
                );

            const beaconTopY =
                beaconBottomY -
                beaconHeight;

            ctx.fillRect(
                beaconCenterX - beaconWidth / 2,
                beaconTopY,
                beaconWidth,
                beaconHeight
            );

            ctx.fillStyle = '#fff';
            ctx.font = `800 ${Math.max(9 * ratio, 17 * scale)}px sans-serif`;
            ctx.textAlign = 'center';

            ctx.fillText(
                objective.beacon_lit ? 'LIT' : 'BEACON',
                beaconCenterX,
                beaconTopY - (8 * ratio)
            );
        });
        state.keepers.forEach(keeper => {
            keeperRenderState({ campfire_id: 'shared' }, keeper, ownAssignmentId, deltaSeconds);
        });
        reconcileRenderedKeeperBodies({ campfire_id: 'shared' }, state.keepers);
        state.keepers.forEach(keeper => {
            const rendered = local.renderKeepers.get(`shared:${keeper.assignment_id}`);
            const identity = local.identityCache.get(String(keeper.assignment_id)) || {};
            const theme = stage.teams.find(team => Number(team.campfire_id) === Number(keeper.campfire_id))?.theme || stage.golden_unity_theme || {};
            const x = sx(rendered.x);
            const y = sy(rendered.y);
            const bodyWidth = keeper.width * scale;
            const bodyHeight = keeper.height * scale;
            const corner = Math.max(2 * ratio, Math.min(bodyWidth, bodyHeight) * 0.1);
            ctx.globalAlpha = keeper.disconnected_at_ms !== null ? .45 : 1;
            ctx.fillStyle = theme.primary || '#57d6ff';
            ctx.beginPath(); ctx.roundRect(x, y, bodyWidth, bodyHeight, corner); ctx.fill();
            ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, bodyWidth, bodyHeight, corner); ctx.clip();
            const image = avatarImage(identity.profile_picture);
            if (image?.complete && image.naturalWidth) ctx.drawImage(image, x, y, bodyWidth, bodyHeight);
            else {
                ctx.fillStyle = '#15192b'; ctx.fillRect(x, y, bodyWidth, bodyHeight);
                ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.max(9, bodyHeight * .42)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(identity.initials || '?', x + bodyWidth / 2, y + bodyHeight / 2);
            }
            ctx.restore();
            ctx.fillStyle = theme.accent || '#fff'; ctx.font = `900 ${Math.max(11 * ratio, 17 * scale)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
            if (!controllerView) { ctx.fillText(`${theme.symbol || ''} K${keeper.slot_number}`, x + bodyWidth / 2, y + bodyHeight + (15 * ratio)); }
            if (Number(keeper.assignment_id) === Number(ownAssignmentId)) {
                ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(2 * ratio, 3 * scale);
                ctx.strokeRect(x - 5 * ratio, y - 5 * ratio, bodyWidth + 10 * ratio, bodyHeight + 10 * ratio);
                ctx.fillText('YOU', x + bodyWidth / 2, y - (9 * ratio));
            }
            ctx.globalAlpha = 1;
        });
        state.flames.forEach(flame => {
            let flameX = flame.x, flameY = flame.y;
            const bearer = state.keepers.find(keeper => Number(keeper.assignment_id) === Number(flame.bearer_assignment_id));
            if (bearer) {
                const rendered = local.renderKeepers.get(`shared:${bearer.assignment_id}`);
                if (rendered) { flameX = rendered.x + bearer.width / 2; flameY = rendered.y - 26; }
            }
            const flameCssPx = controllerView
                ? CONTROLLER_FLAME_CSS_PX
                : PROJECTOR_FLAME_CSS_PX;

            ctx.fillStyle = '#ffb347';
            ctx.font = `${Math.max(
                flameCssPx * ratio,
                38 * scale
            )}px sans-serif`;
            ctx.textAlign = 'center';

            ctx.fillText(
                '🔥',
                sx(flameX),
                sy(flameY)
            );
        });
        ctx.textAlign = 'start';
    }

    function animate(timestamp) {
        const deltaSeconds = local.lastFrameAt ? Math.min(.1, (timestamp - local.lastFrameAt) / 1000) : 0;
        local.lastFrameAt = timestamp;
        const mission = currentMission(), own = ownTeam(mission), assignment = local.context?.assignment;
        if (mission?.world) {
            drawSharedWorld(byId('campfireCarryFlameControllerCanvas'), mission, assignment?.id, deltaSeconds, true);
            drawSharedWorld(byId('campfireCarryFlameProjectorCanvas'), mission, null, deltaSeconds, false);
        } else {
            if (mission && own) drawWorld(byId('campfireCarryFlameControllerCanvas'), mission, own, assignment?.id, deltaSeconds, true);
            mission?.teams?.forEach(team => drawWorld(document.querySelector(`[data-campfire-canvas="${team.campfire_id}"]`), mission, team, null, deltaSeconds, false));
        }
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
        if (!mission) releaseAllControls();
        refreshIdentityCache(mission);
        if (mission?.world_version && mission.world_version !== local.worldVersion) {
            local.worldVersion = mission.world_version;
            local.renderKeepers.clear();
            local.held.left = false; local.held.right = false;
            local.predictedJumpAt = 0; local.lastFrameAt = 0; local.syncKey = null;
        }
        if (mission && mission.generated_at_ms !== local.missionGeneratedAtMs) {
            local.missionGeneratedAtMs = mission.generated_at_ms;
            local.missionReceivedAtMs = Date.now();
            if (mission.phase !== 'active') local.syncKey = null;
        }
        renderHost(); renderController(); renderProjector();
        if (!local.timer) local.timer = root.setInterval(tick, 250);
        if (!local.animationFrame && root.requestAnimationFrame) local.animationFrame = root.requestAnimationFrame(animate);
    }

    function receiveQuickSignal(payload) {
        if (!isCarryRound() || Number(payload?.challenge_id) !== Number(currentRound()?.challenge_id)) return;
        feedback(`K${payload.keeper_number || '?'}: ${payload.signal}`, 'success');
    }

    root.CampfireCarryFlame = Object.freeze({
        render,
        receiveQuickSignal,
        reconcileRenderedKeeperPositions
    });
})(window);
