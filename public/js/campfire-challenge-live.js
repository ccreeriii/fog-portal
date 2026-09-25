'use strict';

(function initializeCampfireChallengeLive(root) {
    const DISCOVERY_INTERVAL_MS =
        5000;

    const LEASE_REFRESH_INTERVAL_MS =
        10000;

    const DEVICE_STORAGE_KEY =
        'fog.campfireChallenge.controllerDevice.v1';

    const LEASE_STORAGE_PREFIX =
        'fog.campfireChallenge.controllerLease.v1.';

    const state = {
        lobby:
            null,

        challengeId:
            null,

        socket:
            null,

        socketChallengeId:
            null,

        snapshot:
            null,

        snapshotReceivedAtMs:
            0,

        connected:
            false,

        connecting:
            false,

        discoverTimer:
            null,

        leaseTimer:
            null,

        timerRenderTimer:
            null,

        projectorOpen:
            false,

        deviceId:
            null,

        lease:
            null
    };

    const byId =
        id =>
            document.getElementById(
                id
            );

    function panelVisible() {
        const panel =
            byId(
                'gamesChallengePanel'
            );

        return Boolean(
            panel &&
            !panel.hidden &&
            document.visibilityState !==
                'hidden'
        );
    }

    function managerPermission() {
        return (
            typeof root.hasPerm ===
                'function' &&
            root.hasPerm(
                'access_discipleship'
            ) &&
            root.hasPerm(
                'edit_entries'
            )
        );
    }

    function readJson(
        response
    ) {
        return response
            .json()
            .catch(
                () => ({})
            );
    }

    async function requestJson(
        url
    ) {
        const response =
            await fetch(
                url,
                {
                    credentials:
                        'same-origin',

                    headers: {
                        Accept:
                            'application/json'
                    }
                }
            );

        const data =
            await readJson(
                response
            );

        if (!response.ok) {
            const error =
                new Error(
                    data.error ||
                    data.message ||
                    `Request failed (${response.status}).`
                );

            error.code =
                data.code ||
                'REQUEST_FAILED';

            throw error;
        }

        return data;
    }

    function randomHex(
        byteLength
    ) {
        if (
            !root.crypto ||
            typeof root.crypto.getRandomValues !==
                'function'
        ) {
            return null;
        }

        const bytes =
            new Uint8Array(
                byteLength
            );

        root.crypto
            .getRandomValues(
                bytes
            );

        return Array
            .from(
                bytes,
                value =>
                    value
                        .toString(16)
                        .padStart(
                            2,
                            '0'
                        )
            )
            .join('');
    }

    function secureId(
        prefix
    ) {
        if (
            root.crypto &&
            typeof root.crypto.randomUUID ===
                'function'
        ) {
            return (
                prefix +
                root.crypto
                    .randomUUID()
                    .replace(
                        /[^A-Za-z0-9._:-]/g,
                        ''
                    )
            );
        }

        const hex =
            randomHex(
                24
            );

        return hex
            ? prefix + hex
            : null;
    }

    function getDeviceId() {
        if (state.deviceId) {
            return state.deviceId;
        }

        try {
            const stored =
                root.sessionStorage
                    .getItem(
                        DEVICE_STORAGE_KEY
                    );

            if (
                stored &&
                stored.length >= 16 &&
                stored.length <= 128
            ) {
                state.deviceId =
                    stored;

                return stored;
            }
        } catch (error) {
            // Continue with an in-memory secure ID.
        }

        const generated =
            secureId(
                'cc-device-'
            );

        if (!generated) {
            return null;
        }

        state.deviceId =
            generated;

        try {
            root.sessionStorage
                .setItem(
                    DEVICE_STORAGE_KEY,
                    generated
                );
        } catch (error) {
            // In-memory identity still works for this page session.
        }

        return generated;
    }

    function leaseStorageKey(
        challengeId
    ) {
        return (
            LEASE_STORAGE_PREFIX +
            String(
                challengeId
            )
        );
    }

    function loadStoredLease(
        challengeId
    ) {
        if (!challengeId) {
            return null;
        }

        try {
            const raw =
                root.sessionStorage
                    .getItem(
                        leaseStorageKey(
                            challengeId
                        )
                    );

            if (!raw) {
                return null;
            }

            const parsed =
                JSON.parse(
                    raw
                );

            if (
                !parsed ||
                !Number.isSafeInteger(
                    Number(
                        parsed.assignment_id
                    )
                ) ||
                typeof parsed.lease_token !==
                    'string'
            ) {
                return null;
            }

            return {
                assignment_id:
                    Number(
                        parsed.assignment_id
                    ),

                round_id:
                    Number(
                        parsed.round_id
                    ),

                device_id:
                    parsed.device_id,

                lease_token:
                    parsed.lease_token,

                lease_generation:
                    Number(
                        parsed.lease_generation ||
                        0
                    ),

                lease_expires_at_ms:
                    Number(
                        parsed.lease_expires_at_ms ||
                        0
                    )
            };
        } catch (error) {
            return null;
        }
    }

    function saveLease(
        challengeId,
        lease
    ) {
        state.lease =
            lease;

        try {
            root.sessionStorage
                .setItem(
                    leaseStorageKey(
                        challengeId
                    ),
                    JSON.stringify(
                        lease
                    )
                );
        } catch (error) {
            // Memory state remains authoritative for this tab.
        }
    }

    function clearLease() {
        const challengeId =
            state.challengeId;

        state.lease =
            null;

        if (!challengeId) {
            return;
        }

        try {
            root.sessionStorage
                .removeItem(
                    leaseStorageKey(
                        challengeId
                    )
                );
        } catch (error) {
            // Ignore storage cleanup failure.
        }
    }

    function setConnection(
        mode,
        title,
        detail
    ) {
        const dot =
            byId(
                'campfireChallengeRealtimeDot'
            );

        const titleNode =
            byId(
                'campfireChallengeRealtimeStatus'
            );

        const detailNode =
            byId(
                'campfireChallengeRealtimeDetail'
            );

        if (dot) {
            dot.className =
                'campfire-live-dot';

            if (mode) {
                dot.classList.add(
                    `campfire-live-dot--${mode}`
                );
            }
        }

        if (titleNode) {
            titleNode.textContent =
                title;
        }

        if (detailNode) {
            detailNode.textContent =
                detail;
        }

        renderProjectorConnection();
    }

    function setFeedback(
        message,
        mode = ''
    ) {
        const node =
            byId(
                'campfireChallengeLiveFeedback'
            );

        if (!node) {
            return;
        }

        node.textContent =
            message || '';

        node.className =
            'campfire-live-feedback';

        if (mode) {
            node.classList.add(
                `campfire-live-feedback--${mode}`
            );
        }
    }

    function socketErrorMessage(
        response,
        fallback
    ) {
        return (
            response &&
            (
                response.error ||
                response.message
            )
        ) ||
        fallback;
    }

    function emitAck(
        eventName,
        payload
    ) {
        return new Promise(
            (resolve, reject) => {
                if (
                    !state.socket ||
                    !state.socket.connected
                ) {
                    reject(
                        new Error(
                            'Realtime connection is not ready.'
                        )
                    );

                    return;
                }

                state.socket.timeout(
                    6000
                ).emit(
                    eventName,
                    payload,
                    (
                        timeoutError,
                        response
                    ) => {
                        if (timeoutError) {
                            reject(
                                new Error(
                                    'Realtime command timed out.'
                                )
                            );

                            return;
                        }

                        resolve(
                            response || {}
                        );
                    }
                );
            }
        );
    }

    function currentRound() {
        return (
            state.snapshot &&
            state.snapshot.round
        ) ||
        null;
    }

    function currentControllers() {
        return Array.isArray(
            state.snapshot &&
                state.snapshot.controllers
        )
            ? state.snapshot.controllers
            : [];
    }

    function myYouthId() {
        return Number(
            state.lobby &&
            state.lobby.me &&
            state.lobby.me.youth_id
        ) || null;
    }

    function myAssignment() {
        const youthId =
            myYouthId();

        if (!youthId) {
            return null;
        }

        return (
            currentControllers()
                .find(
                    controller =>
                        Number(
                            controller.youth_id
                        ) ===
                        youthId
                ) ||
            null
        );
    }

    function controllerName(
        controller
    ) {
        return (
            controller.name ||
            `Member ${controller.youth_id}`
        );
    }

    function formatRoundStatus(
        status
    ) {
        const labels = {
            setup:
                'Preparing',

            active:
                'Live',

            paused:
                'Paused',

            completed:
                'Completed',

            cancelled:
                'Cancelled'
        };

        return (
            labels[status] ||
            status ||
            'Waiting'
        );
    }

    function formatClock(
        milliseconds
    ) {
        if (
            milliseconds ===
                null ||
            milliseconds ===
                undefined ||
            !Number.isFinite(
                Number(
                    milliseconds
                )
            )
        ) {
            return '--:--';
        }

        const seconds =
            Math.max(
                0,
                Math.ceil(
                    Number(
                        milliseconds
                    ) /
                    1000
                )
            );

        const minutes =
            Math.floor(
                seconds /
                60
            );

        const remainder =
            seconds %
            60;

        return (
            `${String(minutes).padStart(2, '0')}:` +
            String(remainder)
                .padStart(
                    2,
                    '0'
                )
        );
    }

    function displayedRemainingMs() {
        const round =
            currentRound();

        if (
            !round ||
            round.remaining_ms ===
                null ||
            round.remaining_ms ===
                undefined
        ) {
            return null;
        }

        let remaining =
            Number(
                round.remaining_ms
            );

        if (
            round.status ===
                'active' &&
            state.snapshotReceivedAtMs
        ) {
            remaining -=
                Math.max(
                    0,
                    Date.now() -
                        state
                            .snapshotReceivedAtMs
                );
        }

        return Math.max(
            0,
            remaining
        );
    }

    function renderTimer() {
        const value =
            formatClock(
                displayedRemainingMs()
            );

        const node =
            byId(
                'campfireChallengeRoundTimer'
            );

        if (node) {
            node.textContent =
                value;
        }

        const projectorTimer =
            byId(
                'campfireChallengeProjectorTimer'
            );

        if (projectorTimer) {
            projectorTimer.textContent =
                value;
        }
    }

    /* ======================================================
     * CAMPFIRE CHALLENGE PROJECTOR DISPLAY START
     *
     * DISPLAY-ONLY CONTRACT:
     * - consumes authoritative state already received through
     *   challenge:snapshot
     * - sends no score command
     * - sends no round command
     * - sends no controller command
     * ====================================================== */

    function projectorSurface() {
        return byId(
            'campfireChallengeProjector'
        );
    }

    function renderProjectorConnection() {
        const badge =
            byId(
                'campfireChallengeProjectorConnection'
            );

        const dot =
            byId(
                'campfireChallengeProjectorDot'
            );

        if (!badge || !dot) {
            return;
        }

        dot.className =
            'campfire-projector-dot';

        if (state.connected) {
            dot.classList.add(
                'campfire-projector-dot--online'
            );

            badge.textContent =
                'Live connection';

            return;
        }

        dot.classList.add(
            'campfire-projector-dot--connecting'
        );

        badge.textContent =
            state.challengeId
                ? 'Reconnecting'
                : 'Waiting';
    }

    function renderProjectorFullscreenState() {
        const surface =
            projectorSurface();

        const button =
            byId(
                'campfireChallengeProjectorFullscreen'
            );

        if (!surface || !button) {
            return;
        }

        const fullscreen =
            document.fullscreenElement ===
                surface;

        button.textContent =
            fullscreen
                ? 'Exit Fullscreen'
                : 'Fullscreen';

        button.setAttribute(
            'aria-pressed',
            fullscreen
                ? 'true'
                : 'false'
        );

        const supported =
            typeof surface.requestFullscreen ===
                'function' ||
            fullscreen;

        button.hidden =
            !supported;
    }

    function projectorChallengeTitle() {
        return (
            state.snapshot &&
            state.snapshot.challenge &&
            state.snapshot.challenge.title
        ) ||
        (
            state.lobby &&
            state.lobby.challenge &&
            state.lobby.challenge.title
        ) ||
        'Campfire Challenge';
    }

    function projectorControllersForTeam(
        team
    ) {
        const teamId =
            Number(
                team &&
                team.campfire_id
            ) ||
            null;

        const teamName =
            String(
                (
                    team &&
                    team.name
                ) ||
                ''
            )
                .trim()
                .toLowerCase();

        return currentControllers()
            .filter(
                controller => {
                    const controllerTeamId =
                        Number(
                            controller &&
                            controller.campfire_id
                        ) ||
                        null;

                    const controllerTeamName =
                        String(
                            (
                                controller &&
                                controller.campfire_name
                            ) ||
                            ''
                        )
                            .trim()
                            .toLowerCase();

                    if (
                        teamId &&
                        controllerTeamId
                    ) {
                        return (
                            teamId ===
                            controllerTeamId
                        );
                    }

                    return Boolean(
                        teamName &&
                        controllerTeamName &&
                        teamName ===
                            controllerTeamName
                    );
                }
            )
            .sort(
                (
                    left,
                    right
                ) =>
                    Number(
                        left.slot_number ||
                        0
                    ) -
                    Number(
                        right.slot_number ||
                        0
                    )
            );
    }

    function renderProjectorTeams() {
        const container =
            byId(
                'campfireChallengeProjectorTeams'
            );

        if (!container) {
            return;
        }

        container.replaceChildren();

        const teams =
            Array.isArray(
                state.snapshot &&
                state.snapshot.teams
            )
                ? state.snapshot.teams
                : [];

        container.dataset.teamCount =
            String(
                teams.length
            );

        const limits =
            state.snapshot &&
            state.snapshot.controller_limits
                ? state.snapshot
                    .controller_limits
                : {};

        const minimum =
            Number(
                limits.minimum ||
                3
            );

        const maximum =
            Number(
                limits.maximum ||
                5
            );

        if (
            teams.length ===
            0
        ) {
            container.removeAttribute(
                'data-team-count'
            );

            const empty =
                document.createElement(
                    'div'
                );

            empty.className =
                'campfire-projector-empty';

            empty.textContent =
                'Campfire scores will appear when the host prepares a round.';

            container.appendChild(
                empty
            );

            return;
        }

        teams.forEach(
            team => {
                const count =
                    Number(
                        team.controller_count ||
                        0
                    );

                const ready =
                    count >=
                    minimum;

                const controllers =
                    projectorControllersForTeam(
                        team
                    );

                const card =
                    document.createElement(
                        'article'
                    );

                card.className =
                    'campfire-projector-team';

                if (ready) {
                    card.classList.add(
                        'campfire-projector-team--ready'
                    );
                }

                const header =
                    document.createElement(
                        'div'
                    );

                header.className =
                    'campfire-projector-team-header';

                const name =
                    document.createElement(
                        'h3'
                    );

                name.textContent =
                    team.name ||
                    'Campfire';

                const readiness =
                    document.createElement(
                        'span'
                    );

                readiness.className =
                    'campfire-projector-readiness';

                if (ready) {
                    readiness.textContent =
                        `${count}/${maximum} controllers assigned · Minimum met`;
                } else {
                    const needed =
                        Math.max(
                            0,
                            minimum -
                            count
                        );

                    readiness.textContent =
                        `${count}/${maximum} controllers assigned · Need ${needed}`;
                }

                header.append(
                    name,
                    readiness
                );

                const scoreBlock =
                    document.createElement(
                        'div'
                    );

                scoreBlock.className =
                    'campfire-projector-team-score-block';

                const score =
                    document.createElement(
                        'strong'
                    );

                score.className =
                    'campfire-projector-score';

                score.textContent =
                    String(
                        Number(
                            team.score ||
                            0
                        )
                    );

                const label =
                    document.createElement(
                        'span'
                    );

                label.className =
                    'campfire-projector-score-label';

                label.textContent =
                    'SCORE';

                scoreBlock.append(
                    score,
                    label
                );

                const roster =
                    document.createElement(
                        'div'
                    );

                roster.className =
                    'campfire-projector-team-roster';

                const rosterTitle =
                    document.createElement(
                        'div'
                    );

                rosterTitle.className =
                    'campfire-projector-team-roster-title';

                rosterTitle.textContent =
                    'Controllers';

                const rosterList =
                    document.createElement(
                        'div'
                    );

                rosterList.className =
                    'campfire-projector-team-roster-list';

                if (
                    controllers.length ===
                    0
                ) {
                    const emptyRoster =
                        document.createElement(
                            'div'
                        );

                    emptyRoster.className =
                        'campfire-projector-team-roster-empty';

                    emptyRoster.textContent =
                        'No active controllers assigned.';

                    rosterList.appendChild(
                        emptyRoster
                    );
                } else {
                    controllers.forEach(
                        controller => {
                            const person =
                                document.createElement(
                                    'div'
                                );

                            person.className =
                                'campfire-projector-team-roster-item';

                            person.textContent =
                                controllerName(
                                    controller
                                );

                            rosterList.appendChild(
                                person
                            );
                        }
                    );
                }

                roster.append(
                    rosterTitle,
                    rosterList
                );

                card.append(
                    header,
                    scoreBlock,
                    roster
                );

                container.appendChild(
                    card
                );
            }
        );
    }

    function renderProjector() {
        const surface =
            projectorSurface();

        if (!surface) {
            return;
        }

        const title =
            byId(
                'campfireChallengeProjectorTitle'
            );

        const roundLabel =
            byId(
                'campfireChallengeProjectorRound'
            );

        const gameLabel =
            byId(
                'campfireChallengeProjectorGame'
            );

        const status =
            byId(
                'campfireChallengeProjectorStatus'
            );

        if (
            !title ||
            !roundLabel ||
            !gameLabel ||
            !status
        ) {
            return;
        }

        const round =
            currentRound();

        title.textContent =
            projectorChallengeTitle();

        if (!round) {
            roundLabel.textContent =
                'Waiting for round';

            gameLabel.textContent =
                'Live Challenge';

            status.textContent =
                'Waiting';

            status.dataset.status =
                'waiting';

            renderProjectorTeams();
            renderProjectorConnection();
            renderProjectorFullscreenState();
            renderTimer();

            return;
        }

        roundLabel.textContent =
            `Round ${round.round_number}`;

        gameLabel.textContent =
            round.game_key ||
            'Live Challenge';

        status.textContent =
            formatRoundStatus(
                round.status
            );

        status.dataset.status =
            round.status ||
            'waiting';

        renderProjectorTeams();
        renderProjectorConnection();
        renderProjectorFullscreenState();
        renderTimer();
    }

    function openProjector() {
        const surface =
            projectorSurface();

        if (!surface) {
            return;
        }

        state.projectorOpen =
            true;

        surface.hidden =
            false;

        surface.setAttribute(
            'aria-hidden',
            'false'
        );

        document.body.classList.add(
            'campfire-projector-open'
        );

        renderProjector();

        const close =
            byId(
                'campfireChallengeProjectorClose'
            );

        close?.focus();
    }

    async function closeProjector() {
        const surface =
            projectorSurface();

        if (!surface) {
            return;
        }

        if (
            document.fullscreenElement ===
                surface &&
            typeof document.exitFullscreen ===
                'function'
        ) {
            try {
                await document
                    .exitFullscreen();
            } catch (error) {
                // Projector overlay can still close normally.
            }
        }

        state.projectorOpen =
            false;

        surface.hidden =
            true;

        surface.setAttribute(
            'aria-hidden',
            'true'
        );

        document.body.classList.remove(
            'campfire-projector-open'
        );
    }

    async function toggleProjectorFullscreen() {
        const surface =
            projectorSurface();

        if (!surface) {
            return;
        }

        if (
            document.fullscreenElement ===
            surface
        ) {
            if (
                typeof document.exitFullscreen ===
                    'function'
            ) {
                await document
                    .exitFullscreen();
            }

            renderProjectorFullscreenState();

            return;
        }

        if (
            typeof surface.requestFullscreen ===
                'function'
        ) {
            await surface
                .requestFullscreen();

            renderProjectorFullscreenState();
        }
    }

    /* CAMPFIRE CHALLENGE PROJECTOR DISPLAY END */

    function renderTeams() {
        const container =
            byId(
                'campfireChallengeLiveTeams'
            );

        if (!container) {
            return;
        }

        container.replaceChildren();

        const teams =
            Array.isArray(
                state.snapshot &&
                    state.snapshot.teams
            )
                ? state.snapshot.teams
                : [];

        if (
            teams.length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-live-muted';

            empty.textContent =
                'Team scores will appear when a round is prepared.';

            container.appendChild(
                empty
            );

            return;
        }

        teams.forEach(
            team => {
                const item =
                    document.createElement(
                        'div'
                    );

                item.className =
                    'campfire-live-team';

                const copy =
                    document.createElement(
                        'div'
                    );

                const name =
                    document.createElement(
                        'strong'
                    );

                name.textContent =
                    team.name ||
                    'Campfire';

                const detail =
                    document.createElement(
                        'small'
                    );

                detail.textContent =
                    `${Number(team.controller_count || 0)} controller` +
                    `${Number(team.controller_count || 0) === 1 ? '' : 's'}`;

                copy.append(
                    name,
                    detail
                );

                const score =
                    document.createElement(
                        'span'
                    );

                score.className =
                    'campfire-live-team-score';

                score.textContent =
                    String(
                        Number(
                            team.score ||
                            0
                        )
                    );

                item.append(
                    copy,
                    score
                );

                container.appendChild(
                    item
                );
            }
        );
    }

    async function releaseControllerAsHost(
        assignmentId
    ) {
        try {
            setFeedback(
                'Releasing controller…'
            );

            const response =
                await emitAck(
                    'challenge:controller:release',
                    {
                        assignment_id:
                            assignmentId
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to release controller.'
                    )
                );
            }

            setFeedback(
                'Controller released.',
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        }
    }

    function renderControllers() {
        const container =
            byId(
                'campfireChallengeLiveControllers'
            );

        if (!container) {
            return;
        }

        container.replaceChildren();

        const controllers =
            currentControllers();

        if (
            controllers.length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-live-muted';

            empty.textContent =
                'No controllers have claimed a slot yet.';

            container.appendChild(
                empty
            );

            return;
        }

        controllers.forEach(
            controller => {
                const item =
                    document.createElement(
                        'div'
                    );

                item.className =
                    'campfire-live-controller';

                const copy =
                    document.createElement(
                        'div'
                    );

                copy.className =
                    'campfire-live-controller-copy';

                const name =
                    document.createElement(
                        'strong'
                    );

                name.textContent =
                    controllerName(
                        controller
                    );

                const detail =
                    document.createElement(
                        'small'
                    );

                detail.textContent =
                    `${controller.campfire_name || 'Campfire'} · Slot ${controller.slot_number}`;

                copy.append(
                    name,
                    detail
                );

                item.appendChild(
                    copy
                );

                if (
                    state.snapshot &&
                    state.snapshot.can_manage &&
                    currentRound() &&
                    currentRound().status ===
                        'setup'
                ) {
                    const release =
                        document.createElement(
                            'button'
                        );

                    release.type =
                        'button';

                    release.className =
                        'btn btn-outline btn-sm';

                    release.textContent =
                        'Release';

                    release.addEventListener(
                        'click',
                        () =>
                            releaseControllerAsHost(
                                controller.id
                            )
                    );

                    item.appendChild(
                        release
                    );
                }

                container.appendChild(
                    item
                );
            }
        );
    }

    function renderHostConsole() {
        const host =
            byId(
                'campfireChallengeHostConsole'
            );

        const form =
            byId(
                'campfireChallengeRoundCreateForm'
            );

        const roundCard =
            byId(
                'campfireChallengeRoundCard'
            );

        const roundTitle =
            byId(
                'campfireChallengeRoundTitle'
            );

        const roundMeta =
            byId(
                'campfireChallengeRoundMeta'
            );

        const roundStatus =
            byId(
                'campfireChallengeRoundStatus'
            );

        if (
            !host ||
            !form ||
            !roundCard ||
            !roundTitle ||
            !roundMeta ||
            !roundStatus
        ) {
            return;
        }

        const canManage =
            Boolean(
                state.snapshot &&
                state.snapshot.can_manage
            );

        host.hidden =
            !canManage;

        if (!canManage) {
            return;
        }

        const round =
            currentRound();

        form.hidden =
            Boolean(
                round &&
                [
                    'setup',
                    'active',
                    'paused'
                ].includes(
                    round.status
                )
            );

        if (!round) {
            roundCard.classList.add(
                'campfire-live-round-card--empty'
            );

            roundTitle.textContent =
                'No round prepared';

            roundMeta.textContent =
                'Create the first round when your Campfires are ready.';

            roundStatus.textContent =
                'Waiting';

            renderTimer();

            renderHostButtons();

            return;
        }

        roundCard.classList.remove(
            'campfire-live-round-card--empty'
        );

        roundTitle.textContent =
            `Round ${round.round_number}`;

        roundMeta.textContent =
            `${round.game_key}` +
            (
                round.duration_ms
                    ? ` · ${Math.round(
                        Number(
                            round.duration_ms
                        ) /
                        1000
                    )} sec`
                    : ''
            );

        roundStatus.textContent =
            formatRoundStatus(
                round.status
            );

        renderTimer();
        renderHostButtons();
    }

    function renderHostButtons() {
        const start =
            byId(
                'campfireChallengeRoundStart'
            );

        const pause =
            byId(
                'campfireChallengeRoundPause'
            );

        const resume =
            byId(
                'campfireChallengeRoundResume'
            );

        const complete =
            byId(
                'campfireChallengeRoundComplete'
            );

        const readiness =
            byId(
                'campfireChallengeRoundReadiness'
            );

        const round =
            currentRound();

        if (
            !start ||
            !pause ||
            !resume ||
            !complete
        ) {
            return;
        }

        const setup =
            Boolean(
                round &&
                round.status ===
                    'setup'
            );

        const active =
            Boolean(
                round &&
                round.status ===
                    'active'
            );

        const paused =
            Boolean(
                round &&
                round.status ===
                    'paused'
            );

        start.hidden =
            !setup;

        pause.hidden =
            !active;

        resume.hidden =
            !paused;

        complete.hidden =
            !(
                active ||
                paused
            );

        pause.disabled =
            active &&
            !state.connected;

        resume.disabled =
            paused &&
            !state.connected;

        complete.disabled =
            (
                active ||
                paused
            ) &&
            !state.connected;

        if (!readiness) {
            return;
        }

        readiness.classList.remove(
            'campfire-live-readiness--error'
        );

        if (!setup) {
            readiness.hidden =
                true;

            readiness.textContent =
                '';

            readiness.dataset.ready =
                'false';

            start.disabled =
                false;

            start.removeAttribute(
                'title'
            );

            return;
        }

        const teams =
            Array.isArray(
                state.snapshot &&
                state.snapshot.teams
            )
                ? state.snapshot.teams
                : [];

        const limits =
            state.snapshot &&
            state.snapshot.controller_limits
                ? state.snapshot
                    .controller_limits
                : {};

        const minimum =
            Math.max(
                1,
                Number(
                    limits.minimum ||
                    3
                )
            );

        const statusParts =
            teams.map(
                team => {
                    const count =
                        Number(
                            team.controller_count ||
                            0
                        );

                    return (
                        `${team.name || 'Campfire'} ` +
                        `${count}/${minimum}`
                    );
                }
            );

        const assignmentsReady =
            teams.length > 0 &&
            teams.every(
                team =>
                    Number(
                        team.controller_count ||
                        0
                    ) >=
                    minimum
            );

        readiness.hidden =
            false;

        readiness.dataset.ready =
            assignmentsReady
                ? 'true'
                : 'false';

        if (assignmentsReady) {
            readiness.textContent =
                (
                    `Controller assignment minimum met: ` +
                    `${statusParts.join(' · ')}. ` +
                    `Start will also verify each controller's live device connection.`
                );
        } else {
            readiness.textContent =
                (
                    `Need at least ${minimum} controllers per Campfire before Start: ` +
                    `${statusParts.join(' · ')}.`
                );
        }

        start.disabled =
            !assignmentsReady ||
            !state.connected;

        if (!state.connected) {
            start.title =
                'Realtime connection is required before starting.';
        } else if (!assignmentsReady) {
            start.title =
                `Each Campfire needs at least ${minimum} assigned controllers.`;
        } else {
            start.removeAttribute(
                'title'
            );
        }
    }

    function leaseAppearsUsable(
        assignment
    ) {
        return Boolean(
            assignment &&
            state.lease &&
            Number(
                state.lease
                    .assignment_id
            ) ===
                Number(
                    assignment.id
                ) &&
            typeof state.lease
                .lease_token ===
                'string' &&
            state.lease
                .lease_token
                .length >= 32
        );
    }

    function renderControllerConsole() {
        const consoleNode =
            byId(
                'campfireChallengeControllerConsole'
            );

        const stateNode =
            byId(
                'campfireChallengeControllerState'
            );

        const stateTitle =
            byId(
                'campfireChallengeControllerStateTitle'
            );

        const stateDetail =
            byId(
                'campfireChallengeControllerStateDetail'
            );

        const claim =
            byId(
                'campfireChallengeControllerClaim'
            );

        const recover =
            byId(
                'campfireChallengeControllerRecover'
            );

        const release =
            byId(
                'campfireChallengeControllerRelease'
            );

        const scorePad =
            byId(
                'campfireChallengeControllerScorePad'
            );

        if (
            !consoleNode ||
            !stateNode ||
            !stateTitle ||
            !stateDetail ||
            !claim ||
            !recover ||
            !release ||
            !scorePad
        ) {
            return;
        }

        const round =
            currentRound();

        const assignment =
            myAssignment();

        const joined =
            Boolean(
                state.lobby &&
                state.lobby.me
            );

        consoleNode.hidden =
            !joined;

        if (!joined) {
            return;
        }

        stateNode.className =
            'campfire-live-controller-state';

        claim.hidden =
            true;

        recover.hidden =
            true;

        release.hidden =
            true;

        scorePad.hidden =
            true;

        if (!round) {
            stateTitle.textContent =
                'Waiting for the host';

            stateDetail.textContent =
                'You are in the lobby. A controller slot becomes available when a round is prepared.';

            return;
        }

        if (!assignment) {
            stateTitle.textContent =
                'Controller slot available';

            stateDetail.textContent =
                round.status ===
                    'setup'
                    ? 'Claim one of your Campfire’s controller slots before the round begins.'
                    : 'This round is already underway and you do not have a controller assignment.';

            claim.hidden =
                round.status !==
                    'setup';

            return;
        }

        const hasLease =
            leaseAppearsUsable(
                assignment
            );

        stateTitle.textContent =
            `Controller · Slot ${assignment.slot_number}`;

        stateDetail.textContent =
            `${assignment.campfire_name || 'Your Campfire'} · ${formatRoundStatus(round.status)}`;

        if (hasLease) {
            stateNode.classList.add(
                'campfire-live-controller-state--active'
            );
        }

        recover.hidden =
            hasLease;

        release.hidden =
            !(
                round.status ===
                    'setup' &&
                hasLease
            );

        scorePad.hidden =
            !(
                round.status ===
                    'active' &&
                hasLease
            );
    }

    function renderSnapshot() {
        const liveEngine =
            byId(
                'campfireChallengeLiveEngine'
            );

        if (!liveEngine) {
            return;
        }

        liveEngine.hidden =
            !state.challengeId;

        renderHostConsole();
        renderControllerConsole();
        renderTeams();
        renderControllers();
        renderTimer();
        renderProjector();
    }

    function normalizeSnapshotEnvelope(
        envelope
    ) {
        if (
            !envelope ||
            !envelope.snapshot
        ) {
            return;
        }

        let canManage;

        if (
            typeof envelope.can_manage ===
            'boolean'
        ) {
            canManage =
                envelope.can_manage;
        } else if (
            state.lobby &&
            typeof state.lobby.can_manage ===
                'boolean'
        ) {
            canManage =
                state.lobby.can_manage;
        } else if (
            state.snapshot &&
            typeof state.snapshot.can_manage ===
                'boolean'
        ) {
            canManage =
                state.snapshot.can_manage;
        } else {
            canManage =
                managerPermission();
        }

        state.snapshot =
            {
                ...envelope.snapshot,

                can_manage:
                    Boolean(
                        canManage
                    )
            };

        state.snapshotReceivedAtMs =
            Date.now();

        renderSnapshot();

        recoverExistingController()
            .catch(
                () => {}
            );
    }

    function disconnectSocket() {
        if (state.socket) {
            state.socket.removeAllListeners();
            state.socket.disconnect();
        }

        state.socket =
            null;

        state.socketChallengeId =
            null;

        state.connected =
            false;

        state.connecting =
            false;

        setConnection(
            '',
            'Realtime standby',
            'Waiting for a live Challenge.'
        );
    }

    function connectRealtime(
        challengeId
    ) {
        if (
            !challengeId ||
            typeof root.io !==
                'function'
        ) {
            if (
                challengeId &&
                typeof root.io !==
                    'function'
            ) {
                setConnection(
                    'error',
                    'Realtime unavailable',
                    'Socket.IO client did not load.'
                );
            }

            return;
        }

        if (
            state.socket &&
            state.socketChallengeId ===
                challengeId
        ) {
            if (
                !state.socket.connected &&
                !state.connecting
            ) {
                state.connecting =
                    true;

                state.socket.connect();
            }

            return;
        }

        disconnectSocket();

        state.socketChallengeId =
            challengeId;

        state.connecting =
            true;

        setConnection(
            'connecting',
            'Connecting…',
            'Opening the live Challenge channel.'
        );

        const socket =
            root.io({
                autoConnect:
                    false,

                transports: [
                    'polling',
                    'websocket'
                ],

                auth: {
                    challenge_id:
                        challengeId
                }
            });

        state.socket =
            socket;

        socket.on(
            'connect',
            () => {
                state.connected =
                    true;

                state.connecting =
                    false;

                setConnection(
                    'online',
                    'Realtime connected',
                    'Live Challenge state is synchronized.'
                );

                recoverExistingController()
                    .catch(
                        () => {}
                    );
            }
        );

        socket.on(
            'disconnect',
            () => {
                state.connected =
                    false;

                setConnection(
                    'connecting',
                    'Reconnecting…',
                    'Controller ownership is protected while the connection recovers.'
                );
            }
        );

        socket.on(
            'connect_error',
            error => {
                state.connected =
                    false;

                state.connecting =
                    false;

                setConnection(
                    'error',
                    'Realtime connection failed',
                    error.message ||
                    'Unable to connect.'
                );
            }
        );

        socket.on(
            'challenge:error',
            response => {
                setFeedback(
                    socketErrorMessage(
                        response,
                        'Realtime Challenge error.'
                    ),
                    'error'
                );
            }
        );

        socket.on(
            'challenge:snapshot',
            normalizeSnapshotEnvelope
        );

        socket.connect();
    }

    async function discoverLobby({
        silent = true
    } = {}) {
        if (!panelVisible()) {
            return;
        }

        try {
            const data =
                await requestJson(
                    '/api/campfire-challenges/lobby/current'
                );

            const lobby =
                data.lobby ||
                null;

            state.lobby =
                lobby;

            const nextId =
                Number(
                    lobby &&
                    lobby.challenge &&
                    lobby.challenge.id
                ) ||
                null;

            if (
                state.challengeId !==
                nextId
            ) {
                state.challengeId =
                    nextId;

                state.snapshot =
                    null;

                state.snapshotReceivedAtMs =
                    0;

                state.lease =
                    nextId
                        ? loadStoredLease(
                            nextId
                        )
                        : null;

                if (nextId) {
                    connectRealtime(
                        nextId
                    );
                } else {
                    disconnectSocket();
                }
            } else if (
                nextId &&
                (
                    !state.socket ||
                    !state.socket.connected
                )
            ) {
                connectRealtime(
                    nextId
                );
            }

            renderSnapshot();
        } catch (error) {
            if (
                error.code ===
                    'MEMBER_ACCOUNT_REQUIRED'
            ) {
                state.lobby =
                    null;

                return;
            }

            if (!silent) {
                setFeedback(
                    error.message,
                    'error'
                );
            }
        }
    }

    async function createRound(
        event
    ) {
        event.preventDefault();

        const gameKey =
            byId(
                'campfireChallengeRoundGameKey'
            )?.value
                .trim();

        const durationSeconds =
            Number(
                byId(
                    'campfireChallengeRoundDuration'
                )?.value
            );

        if (!gameKey) {
            setFeedback(
                'Enter a game key for this round.',
                'error'
            );

            return;
        }

        if (
            !Number.isSafeInteger(
                durationSeconds
            ) ||
            durationSeconds < 1 ||
            durationSeconds > 3600
        ) {
            setFeedback(
                'Round duration must be between 1 and 3600 seconds.',
                'error'
            );

            return;
        }

        try {
            setFeedback(
                'Preparing round…'
            );

            const response =
                await emitAck(
                    'challenge:round:create',
                    {
                        game_key:
                            gameKey,

                        duration_ms:
                            durationSeconds *
                            1000
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to create round.'
                    )
                );
            }

            setFeedback(
                `Round ${response.round_number} prepared.`,
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        }
    }

    async function roundCommand(
        action
    ) {
        const round =
            currentRound();

        if (!round) {
            return;
        }

        try {
            setFeedback(
                `${action.charAt(0).toUpperCase()}${action.slice(1)} round…`
            );

            const response =
                await emitAck(
                    `challenge:round:${action}`,
                    {
                        round_id:
                            round.id
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        `Unable to ${action} round.`
                    )
                );
            }

            setFeedback(
                `Round ${formatRoundStatus(response.status)}.`,
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );

            if (
                action ===
                    'start'
            ) {
                const readiness =
                    byId(
                        'campfireChallengeRoundReadiness'
                    );

                if (readiness) {
                    readiness.hidden =
                        false;

                    readiness.dataset.ready =
                        'false';

                    readiness.classList.add(
                        'campfire-live-readiness--error'
                    );

                    readiness.textContent =
                        error.message;
                }
            }
        }
    }

    function currentLeasePayload(
        assignment
    ) {
        const deviceId =
            getDeviceId();

        if (!deviceId) {
            throw new Error(
                'Secure browser device identity is unavailable.'
            );
        }

        return {
            assignment_id:
                assignment.id,

            device_id:
                deviceId,

            lease_token:
                state.lease &&
                state.lease
                    .lease_token
                    ? state.lease
                        .lease_token
                    : undefined
        };
    }

    function storeLeaseResponse(
        assignment,
        response
    ) {
        if (
            !response ||
            !response.lease_token
        ) {
            throw new Error(
                'Controller lease token was not returned.'
            );
        }

        const round =
            currentRound();

        saveLease(
            state.challengeId,
            {
                assignment_id:
                    Number(
                        assignment.id
                    ),

                round_id:
                    Number(
                        round &&
                        round.id
                    ),

                device_id:
                    getDeviceId(),

                lease_token:
                    response.lease_token,

                lease_generation:
                    Number(
                        response
                            .lease_generation ||
                        0
                    ),

                lease_expires_at_ms:
                    Number(
                        response
                            .lease_expires_at_ms ||
                        0
                    )
            }
        );
    }

    async function claimController() {
        const round =
            currentRound();

        if (!round) {
            return;
        }

        const deviceId =
            getDeviceId();

        if (!deviceId) {
            setFeedback(
                'Secure browser device identity is unavailable.',
                'error'
            );

            return;
        }

        try {
            setFeedback(
                'Claiming controller slot…'
            );

            const response =
                await emitAck(
                    'challenge:controller:claim',
                    {
                        round_id:
                            round.id,

                        device_id:
                            deviceId,

                        lease_token:
                            state.lease &&
                            state.lease
                                .lease_token
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to claim controller.'
                    )
                );
            }

            storeLeaseResponse(
                {
                    id:
                        response
                            .assignment_id
                },
                response
            );

            setFeedback(
                `Controller slot ${response.slot_number} ready.`,
                'success'
            );

            renderControllerConsole();
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        }
    }

    async function recoverController() {
        const assignment =
            myAssignment();

        if (!assignment) {
            return;
        }

        const deviceId =
            getDeviceId();

        if (!deviceId) {
            throw new Error(
                'Secure browser device identity is unavailable.'
            );
        }

        const response =
            await emitAck(
                'challenge:controller:lease-acquire',
                {
                    assignment_id:
                        assignment.id,

                    device_id:
                        deviceId,

                    lease_token:
                        state.lease &&
                        state.lease
                            .lease_token
                }
            );

        if (!response.success) {
            throw new Error(
                socketErrorMessage(
                    response,
                    'Unable to recover controller.'
                )
            );
        }

        storeLeaseResponse(
            assignment,
            response
        );

        renderControllerConsole();

        return response;
    }

    async function recoverExistingController() {
        if (
            !state.socket ||
            !state.socket.connected
        ) {
            return;
        }

        const assignment =
            myAssignment();

        if (!assignment) {
            return;
        }

        try {
            await recoverController();

            setFeedback(
                'Controller ownership synchronized.',
                'success'
            );
        } catch (error) {
            if (
                /another device/i.test(
                    error.message
                )
            ) {
                clearLease();
                renderControllerConsole();
            }
        }
    }

    async function releaseController() {
        const assignment =
            myAssignment();

        const round =
            currentRound();

        if (
            !assignment ||
            !round ||
            !state.lease
        ) {
            return;
        }

        try {
            setFeedback(
                'Releasing controller…'
            );

            const response =
                await emitAck(
                    'challenge:controller:release-self',
                    {
                        round_id:
                            round.id,

                        assignment_id:
                            assignment.id,

                        device_id:
                            getDeviceId(),

                        lease_token:
                            state.lease
                                .lease_token
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to release controller.'
                    )
                );
            }

            clearLease();

            setFeedback(
                'Controller released.',
                'success'
            );

            renderControllerConsole();
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        }
    }

    async function submitScore(
        delta
    ) {
        const assignment =
            myAssignment();

        const round =
            currentRound();

        if (
            !assignment ||
            !round ||
            !state.lease
        ) {
            return;
        }

        const eventKey =
            secureId(
                'cc-score-'
            );

        if (!eventKey) {
            setFeedback(
                'Secure score event generation is unavailable.',
                'error'
            );

            return;
        }

        try {
            const response =
                await emitAck(
                    'challenge:score',
                    {
                        round_id:
                            round.id,

                        assignment_id:
                            assignment.id,

                        event_key:
                            eventKey,

                        delta,

                        device_id:
                            getDeviceId(),

                        lease_token:
                            state.lease
                                .lease_token
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to submit score.'
                    )
                );
            }

            state.lease
                .lease_expires_at_ms =
                    Date.now() +
                    30000;

            saveLease(
                state.challengeId,
                state.lease
            );

            setFeedback(
                `${delta >= 0 ? '+' : ''}${delta} recorded · Team score ${response.resulting_score}`,
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );

            if (
                /lease/i.test(
                    error.message
                )
            ) {
                recoverExistingController()
                    .catch(
                        () => {}
                    );
            }
        }
    }

    async function refreshLease() {
        const assignment =
            myAssignment();

        if (
            !assignment ||
            !state.lease ||
            !state.socket ||
            !state.socket.connected
        ) {
            return;
        }

        try {
            const response =
                await emitAck(
                    'challenge:controller:lease-refresh',
                    {
                        assignment_id:
                            assignment.id,

                        device_id:
                            getDeviceId(),

                        lease_token:
                            state.lease
                                .lease_token
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to refresh controller lease.'
                    )
                );
            }

            state.lease
                .lease_generation =
                    Number(
                        response
                            .lease_generation ||
                        state.lease
                            .lease_generation ||
                        0
                    );

            state.lease
                .lease_expires_at_ms =
                    Number(
                        response
                            .lease_expires_at_ms ||
                        0
                    );

            saveLease(
                state.challengeId,
                state.lease
            );
        } catch (error) {
            await recoverExistingController();
        }
    }

    function startTimers() {
        if (!state.discoverTimer) {
            state.discoverTimer =
                root.setInterval(
                    () => {
                        discoverLobby({
                            silent:
                                true
                        });
                    },
                    DISCOVERY_INTERVAL_MS
                );
        }

        if (!state.leaseTimer) {
            state.leaseTimer =
                root.setInterval(
                    () => {
                        if (
                            panelVisible()
                        ) {
                            refreshLease()
                                .catch(
                                    () => {}
                                );
                        }
                    },
                    LEASE_REFRESH_INTERVAL_MS
                );
        }

        if (!state.timerRenderTimer) {
            state.timerRenderTimer =
                root.setInterval(
                    renderTimer,
                    250
                );
        }
    }

    function bind() {
        byId(
            'campfireChallengeRoundCreateForm'
        )?.addEventListener(
            'submit',
            createRound
        );

        byId(
            'campfireChallengeRoundStart'
        )?.addEventListener(
            'click',
            () =>
                roundCommand(
                    'start'
                )
        );

        byId(
            'campfireChallengeRoundPause'
        )?.addEventListener(
            'click',
            () =>
                roundCommand(
                    'pause'
                )
        );

        byId(
            'campfireChallengeRoundResume'
        )?.addEventListener(
            'click',
            () =>
                roundCommand(
                    'resume'
                )
        );

        byId(
            'campfireChallengeRoundComplete'
        )?.addEventListener(
            'click',
            () =>
                roundCommand(
                    'complete'
                )
        );

        byId(
            'campfireChallengeControllerClaim'
        )?.addEventListener(
            'click',
            claimController
        );

        byId(
            'campfireChallengeControllerRecover'
        )?.addEventListener(
            'click',
            () => {
                recoverController()
                    .then(
                        () =>
                            setFeedback(
                                'Controller recovered.',
                                'success'
                            )
                    )
                    .catch(
                        error =>
                            setFeedback(
                                error.message,
                                'error'
                            )
                    );
            }
        );

        byId(
            'campfireChallengeControllerRelease'
        )?.addEventListener(
            'click',
            releaseController
        );

        document
            .querySelectorAll(
                '[data-campfire-score-delta]'
            )
            .forEach(
                button => {
                    button.addEventListener(
                        'click',
                        () =>
                            submitScore(
                                Number(
                                    button
                                        .dataset
                                        .campfireScoreDelta
                                )
                            )
                    );
                }
            );

        byId(
            'campfireChallengeOpenProjector'
        )?.addEventListener(
            'click',
            openProjector
        );

        byId(
            'campfireChallengeProjectorClose'
        )?.addEventListener(
            'click',
            () => {
                closeProjector()
                    .catch(
                        () => {}
                    );
            }
        );

        byId(
            'campfireChallengeProjectorFullscreen'
        )?.addEventListener(
            'click',
            () => {
                toggleProjectorFullscreen()
                    .catch(
                        () => {}
                    );
            }
        );

        document.addEventListener(
            'fullscreenchange',
            renderProjectorFullscreenState
        );

        document.addEventListener(
            'keydown',
            event => {
                if (
                    event.key ===
                        'Escape' &&
                    state.projectorOpen &&
                    !document.fullscreenElement
                ) {
                    closeProjector()
                        .catch(
                            () => {}
                        );
                }
            }
        );

        byId(
            'campfireChallengeLobbyRefresh'
        )?.addEventListener(
            'click',
            () =>
                root.setTimeout(
                    () =>
                        discoverLobby({
                            silent:
                                false
                        }),
                    50
                )
        );

        document.addEventListener(
            'visibilitychange',
            () => {
                if (
                    document.visibilityState ===
                    'visible'
                ) {
                    discoverLobby({
                        silent:
                            true
                    });

                    recoverExistingController()
                        .catch(
                            () => {}
                        );
                }
            }
        );
    }

    function init() {
        bind();

        startTimers();

        getDeviceId();

        discoverLobby({
            silent:
                true
        });

        root.setTimeout(
            () =>
                discoverLobby({
                    silent:
                        true
                }),
            1200
        );
    }

    root.CampfireChallengeLive =
        Object.freeze({
            init,
            discoverLobby
        });

    document.addEventListener(
        'DOMContentLoaded',
        init
    );
})(window);
