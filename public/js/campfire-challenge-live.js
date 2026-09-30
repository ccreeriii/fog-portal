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
            null,

        controllerIdentity:
            new Map()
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

    // ============================================================
    // MISSING FLAME — MISSION 01 LIVE UI
    // ============================================================

    const MISSING_FLAME_GAME_KEY =
        'mission.i-am-a-child-of-god';

    const MISSING_FLAME_WINNER_DELAY_MS =
        5 * 1000;


    let missingFlameSubmitting =
        false;

    let missingFlameHostBusy =
        false;

    function isMissingFlameRound(
        round =
            currentRound()
    ) {
        return Boolean(
            round &&
            round.game_key ===
                MISSING_FLAME_GAME_KEY
        );
    }

    function missingFlameMission() {
        const round =
            currentRound();

        if (
            !isMissingFlameRound(
                round
            ) ||
            !state.snapshot ||
            !state.snapshot.mission ||
            state.snapshot.mission
                .round_key !==
                'missing-flame'
        ) {
            return null;
        }

        return state.snapshot.mission;
    }

    function missingFlamePulseRemainingMs(
        mission
    ) {
        if (
            !mission ||
            !mission.pulse ||
            !Number.isFinite(
                Number(
                    mission.pulse
                        .remaining_ms
                )
            )
        ) {
            return 0;
        }

        const snapshotAge =
            Math.max(
                0,
                Date.now() -
                    Number(
                        state.snapshotReceivedAtMs ||
                        Date.now()
                    )
            );

        return Math.max(
            0,
            Number(
                mission.pulse
                    .remaining_ms
            ) -
                snapshotAge
        );
    }

    function missingFlameAnswerRemainingMs(
        mission
    ) {
        if (
            !mission ||
            !mission.answer_timing ||
            !Number.isFinite(
                Number(
                    mission
                        .answer_timing
                        .remaining_ms
                )
            )
        ) {
            return 0;
        }

        const snapshotAge =
            Math.max(
                0,
                Date.now() -
                    Number(
                        state.snapshotReceivedAtMs ||
                        Date.now()
                    )
            );

        return Math.max(
            0,
            Number(
                mission
                    .answer_timing
                    .remaining_ms
            ) -
                snapshotAge
        );
    }

    function missingFlameAnswerOpen(
        mission
    ) {
        if (
            !mission ||
            mission.phase ===
                'revealed'
        ) {
            return false;
        }

        if (
            missingFlamePulseRemainingMs(
                mission
            ) >
            0
        ) {
            return false;
        }

        const timingPresent =
            Boolean(
                mission.answer_timing &&
                Number.isFinite(
                    Number(
                        mission
                            .answer_timing
                            .remaining_ms
                    )
                )
            );

        if (
            timingPresent &&
            missingFlameAnswerRemainingMs(
                mission
            ) <=
            0
        ) {
            return false;
        }

        return Boolean(
            mission.answer_open ||
            mission.phase ===
                'pulse' ||
            mission.phase ===
                'answering'
        );
    }

    function myMissingFlameTeam(
        mission,
        assignment
    ) {
        if (
            !mission ||
            !assignment ||
            !Array.isArray(
                mission.teams
            )
        ) {
            return null;
        }

        return (
            mission.teams.find(
                team =>
                    Number(
                        team.campfire_id
                    ) ===
                    Number(
                        assignment
                            .campfire_id
                    )
            ) ||
            null
        );
    }

    function createMissionElement(
        tag,
        id,
        className
    ) {
        const node =
            root.document
                .createElement(
                    tag
                );

        if (id) {
            node.id =
                id;
        }

        if (className) {
            node.className =
                className;
        }

        return node;
    }

    function ensureMissingFlameControllerUi() {
        let panel =
            byId(
                'campfireChallengeMissingFlameController'
            );

        if (panel) {
            return panel;
        }

        const consoleNode =
            byId(
                'campfireChallengeControllerConsole'
            );

        if (!consoleNode) {
            return null;
        }

        panel =
            createMissionElement(
                'section',
                'campfireChallengeMissingFlameController',
                'campfire-mission-card campfire-mission-controller'
            );

        panel.hidden =
            true;

        panel.innerHTML = `
            <div class="campfire-mission-card__header">
                <div>
                    <span
                        id="campfireChallengeMissingFlameControllerStage"
                        class="campfire-mission-eyebrow"
                    ></span>

                    <h3>
                        🔥 Missing Flame
                    </h3>
                </div>

                <span
                    id="campfireChallengeMissingFlameControllerProgress"
                    class="campfire-mission-progress"
                ></span>
            </div>

            <div
                id="campfireChallengeMissingFlameControllerPulse"
                class="campfire-mission-pulse"
            >
                <strong
                    id="campfireChallengeMissingFlameControllerPulseTitle"
                ></strong>

                <span
                    id="campfireChallengeMissingFlameControllerPulseHint"
                ></span>
            </div>

            <p
                id="campfireChallengeMissingFlameControllerPrompt"
                class="campfire-mission-question"
            ></p>

            <div
                id="campfireChallengeMissingFlameControllerChoices"
                class="campfire-mission-choices"
            ></div>

            <div
                id="campfireChallengeMissingFlameControllerLock"
                class="campfire-mission-lock"
            ></div>

            <div
                id="campfireChallengeMissingFlameControllerReveal"
                class="campfire-mission-reveal"
                hidden
            >
                <span class="campfire-mission-reveal__call">
                    🔥 SAY IT TOGETHER
                </span>

                <strong
                    id="campfireChallengeMissingFlameControllerStatement"
                    class="campfire-mission-reveal__statement"
                ></strong>

                <span
                    id="campfireChallengeMissingFlameControllerReference"
                    class="campfire-mission-reveal__reference"
                ></span>
            </div>
        `;

        consoleNode.appendChild(
            panel
        );

        const choices =
            byId(
                'campfireChallengeMissingFlameControllerChoices'
            );

        choices?.addEventListener(
            'click',
            event => {
                const target =
                    event.target &&
                    typeof event.target
                        .closest ===
                        'function'
                        ? event.target.closest(
                            'button[data-choice-index]'
                        )
                        : null;

                if (!target) {
                    return;
                }

                const choiceIndex =
                    Number(
                        target.dataset
                            .choiceIndex
                    );

                if (
                    !Number.isSafeInteger(
                        choiceIndex
                    )
                ) {
                    return;
                }

                submitMissingFlameChoice(
                    choiceIndex
                );
            }
        );

        return panel;
    }

    function ensureMissingFlameHostUi() {
        let panel =
            byId(
                'campfireChallengeMissingFlameHost'
            );

        if (panel) {
            return panel;
        }

        const complete =
            byId(
                'campfireChallengeRoundComplete'
            );

        const fallback =
            byId(
                'campfireChallengeLiveEngine'
            );

        const anchor =
            complete &&
            complete.parentElement
                ? complete.parentElement
                : fallback;

        if (!anchor) {
            return null;
        }

        panel =
            createMissionElement(
                'section',
                'campfireChallengeMissingFlameHost',
                'campfire-mission-card campfire-mission-host'
            );

        panel.hidden =
            true;

        panel.innerHTML = `
            <div class="campfire-mission-card__header">
                <div>
                    <span class="campfire-mission-eyebrow">
                        Mission 01
                    </span>

                    <h3>
                        🔥 Missing Flame
                    </h3>
                </div>

                <span
                    id="campfireChallengeMissingFlameHostProgress"
                    class="campfire-mission-progress"
                ></span>
            </div>

            <p
                id="campfireChallengeMissingFlameHostStatus"
                class="campfire-mission-host__status"
            ></p>

            <div class="campfire-mission-host__actions">
                <button
                    type="button"
                    id="campfireChallengeMissingFlamePrepare"
                    class="campfire-mission-action campfire-mission-action--primary"
                >
                    🔥 Prepare Missing Flame
                </button>

                <button
                    type="button"
                    id="campfireChallengeMissingFlameReveal"
                    class="campfire-mission-action"
                    hidden
                >
                    Reveal Now
                </button>

                <button
                    type="button"
                    id="campfireChallengeMissingFlameNext"
                    class="campfire-mission-action campfire-mission-action--primary"
                    hidden
                >
                    Next Flame →
                </button>
            </div>
        `;

        if (
            complete &&
            anchor.parentElement
        ) {
            anchor.insertAdjacentElement(
                'afterend',
                panel
            );
        } else {
            anchor.appendChild(
                panel
            );
        }

        byId(
            'campfireChallengeMissingFlamePrepare'
        )?.addEventListener(
            'click',
            prepareMissingFlameRound
        );

        byId(
            'campfireChallengeMissingFlameReveal'
        )?.addEventListener(
            'click',
            revealMissingFlameQuestion
        );

        byId(
            'campfireChallengeMissingFlameNext'
        )?.addEventListener(
            'click',
            advanceMissingFlameQuestion
        );

        return panel;
    }

    function ensureMissingFlameProjectorUi() {
        let panel =
            byId(
                'campfireChallengeMissingFlameProjector'
            );

        if (panel) {
            return panel;
        }

        const surface =
            projectorSurface();

        if (!surface) {
            return null;
        }

        panel =
            createMissionElement(
                'section',
                'campfireChallengeMissingFlameProjector',
                'campfire-mission-projector'
            );

        panel.hidden =
            true;

        panel.innerHTML = `
            <div class="campfire-mission-projector__topline">
                <div>
                    <span
                        id="campfireChallengeMissingFlameProjectorStage"
                        class="campfire-mission-projector__stage"
                    ></span>

                    <span
                        id="campfireChallengeMissingFlameProjectorProgress"
                        class="campfire-mission-projector__progress"
                    ></span>
                </div>

                <div
                    id="campfireChallengeMissingFlameProjectorPulse"
                    class="campfire-mission-projector__pulse"
                ></div>
            </div>

            <div
                id="campfireChallengeMissingFlameProjectorAudience"
                class="campfire-mission-projector__audience"
            ></div>

            <div
                id="campfireChallengeMissingFlameProjectorPrompt"
                class="campfire-mission-projector__question"
            ></div>

            <div
                id="campfireChallengeMissingFlameProjectorChoices"
                class="campfire-mission-projector__choices"
            ></div>

            <div
                id="campfireChallengeMissingFlameProjectorTeams"
                class="campfire-mission-projector__teams"
            ></div>

            <div
                id="campfireChallengeMissingFlameProjectorReveal"
                class="campfire-mission-projector__reveal"
                hidden
            >
                <span class="campfire-mission-projector__declare">
                    🔥 SAY IT TOGETHER!
                </span>

                <strong
                    id="campfireChallengeMissingFlameProjectorStatement"
                ></strong>

                <span
                    id="campfireChallengeMissingFlameProjectorReference"
                ></span>
            </div>
        `;

        surface.appendChild(
            panel
        );

        return panel;
    }

    function renderMissingFlameChoiceButtons(
        question,
        {
            disabled,
            ownTeam
        }
    ) {
        const container =
            byId(
                'campfireChallengeMissingFlameControllerChoices'
            );

        if (
            !container ||
            !question ||
            !Array.isArray(
                question.choices
            )
        ) {
            return;
        }

        const fingerprint =
            [
                question.id,
                ...question.choices
            ].join(
                '\u0001'
            );

        if (
            container.dataset
                .fingerprint !==
            fingerprint
        ) {
            container.textContent =
                '';

            question.choices.forEach(
                (
                    choice,
                    index
                ) => {
                    const button =
                        createMissionElement(
                            'button',
                            null,
                            'campfire-mission-choice'
                        );

                    button.type =
                        'button';

                    button.dataset
                        .choiceIndex =
                        String(
                            index
                        );

                    const number =
                        createMissionElement(
                            'span',
                            null,
                            'campfire-mission-choice__number'
                        );

                    number.textContent =
                        String(
                            index + 1
                        );

                    const label =
                        createMissionElement(
                            'span',
                            null,
                            'campfire-mission-choice__label'
                        );

                    label.textContent =
                        choice;

                    button.append(
                        number,
                        label
                    );

                    container.appendChild(
                        button
                    );
                }
            );

            container.dataset
                .fingerprint =
                fingerprint;
        }

        const buttons =
            container.querySelectorAll(
                'button[data-choice-index]'
            );

        buttons.forEach(
            button => {
                const index =
                    Number(
                        button.dataset
                            .choiceIndex
                    );

                button.disabled =
                    Boolean(
                        disabled
                    );

                button.classList.remove(
                    'campfire-mission-choice--selected',
                    'campfire-mission-choice--correct',
                    'campfire-mission-choice--wrong'
                );

                if (
                    question.revealed
                ) {
                    if (
                        index ===
                        Number(
                            question
                                .correct_choice_index
                        )
                    ) {
                        button.classList.add(
                            'campfire-mission-choice--correct'
                        );
                    }

                    if (
                        ownTeam &&
                        Number.isFinite(
                            Number(
                                ownTeam
                                    .choice_index
                            )
                        ) &&
                        index ===
                            Number(
                                ownTeam
                                    .choice_index
                            )
                    ) {
                        button.classList.add(
                            'campfire-mission-choice--selected'
                        );

                        if (
                            ownTeam.correct ===
                                false
                        ) {
                            button.classList.add(
                                'campfire-mission-choice--wrong'
                            );
                        }
                    }
                }
            }
        );
    }

    function renderMissingFlameController() {
        const panel =
            ensureMissingFlameControllerUi();

        if (!panel) {
            return;
        }

        const round =
            currentRound();

        const mission =
            missingFlameMission();

        const assignment =
            myAssignment();

        const visible =
            Boolean(
                isMissingFlameRound(
                    round
                ) &&
                assignment
            );

        panel.hidden =
            !visible;

        if (!visible) {
            return;
        }

        const stage =
            byId(
                'campfireChallengeMissingFlameControllerStage'
            );

        const progress =
            byId(
                'campfireChallengeMissingFlameControllerProgress'
            );

        const pulse =
            byId(
                'campfireChallengeMissingFlameControllerPulse'
            );

        const pulseTitle =
            byId(
                'campfireChallengeMissingFlameControllerPulseTitle'
            );

        const pulseHint =
            byId(
                'campfireChallengeMissingFlameControllerPulseHint'
            );

        const prompt =
            byId(
                'campfireChallengeMissingFlameControllerPrompt'
            );

        const lock =
            byId(
                'campfireChallengeMissingFlameControllerLock'
            );

        const reveal =
            byId(
                'campfireChallengeMissingFlameControllerReveal'
            );

        const statement =
            byId(
                'campfireChallengeMissingFlameControllerStatement'
            );

        const reference =
            byId(
                'campfireChallengeMissingFlameControllerReference'
            );

        if (
            !mission ||
            !mission.question
        ) {
            if (stage) {
                stage.textContent =
                    'MISSION 01';
            }

            if (progress) {
                progress.textContent =
                    'Ready';
            }

            if (pulseTitle) {
                pulseTitle.textContent =
                    '🔥 Get Ready';
            }

            if (pulseHint) {
                pulseHint.textContent =
                    'Your Campfire is ready. Wait for the host to start.';
            }

            if (prompt) {
                prompt.textContent =
                    'I Am a Child of God · Missing Flame';
            }

            if (lock) {
                lock.textContent =
                    'Your controller slot is ready.';
            }

            const choices =
                byId(
                    'campfireChallengeMissingFlameControllerChoices'
                );

            if (choices) {
                choices.textContent =
                    '';

                delete choices.dataset
                    .fingerprint;
            }

            if (reveal) {
                reveal.hidden =
                    true;
            }

            return;
        }

        const question =
            mission.question;

        const ownTeam =
            myMissingFlameTeam(
                mission,
                assignment
            );

        const answered =
            Boolean(
                ownTeam &&
                ownTeam.answered
            );

        const hasLease =
            leaseAppearsUsable(
                assignment
            );

        const remainingMs =
            missingFlamePulseRemainingMs(
                mission
            );

        const seconds =
            Math.max(
                0,
                Math.ceil(
                    remainingMs /
                    1000
                )
            );

        const answerOpen =
            missingFlameAnswerOpen(
                mission
            );

        if (stage) {
            stage.textContent =
                question.stage_title ||
                'I AM A CHILD OF GOD';
        }

        if (progress) {
            progress.textContent =
                `${question.question_number}/${question.question_total}`;
        }

        if (pulse) {
            pulse.dataset.phase =
                mission.phase;
        }

        if (
            mission.phase ===
                'revealed'
        ) {
            if (pulseTitle) {
                pulseTitle.textContent =
                    '🔥 REVEAL!';
            }

            if (pulseHint) {
                pulseHint.textContent =
                    'Say the completed declaration together.';
            }
        } else if (
            !answerOpen
        ) {
            if (pulseTitle) {
                pulseTitle.textContent =
                    `🔥 CAMPFIRE PULSE · ${seconds}`;
            }

            if (pulseHint) {
                pulseHint.textContent =
                    'Talk with your Campfire. Everyone: raise 1–4 fingers.';
            }
        } else if (answered) {
            if (pulseTitle) {
                pulseTitle.textContent =
                    '🔒 ANSWER LOCKED';
            }

            if (pulseHint) {
                pulseHint.textContent =
                    'Keep it secret until every Campfire is ready.';
            }
        } else {
            if (pulseTitle) {
                pulseTitle.textContent =
                    '🔥 ANSWERS OPEN';
            }

            if (pulseHint) {
                pulseHint.textContent =
                    'One controller locks the official Campfire answer.';
            }
        }

        if (prompt) {
            prompt.textContent =
                question.prompt ||
                '';
        }

        const disabled =
            Boolean(
                missingFlameSubmitting ||
                answered ||
                question.revealed ||
                !answerOpen ||
                !hasLease ||
                round.status !==
                    'active'
            );

        renderMissingFlameChoiceButtons(
            question,
            {
                disabled,
                ownTeam
            }
        );

        if (lock) {
            if (
                question.revealed &&
                ownTeam &&
                ownTeam.answered
            ) {
                lock.textContent =
                    ownTeam.correct
                        ? `🔥 Correct · +${Number(ownTeam.points_awarded || 0)}`
                        : 'Keep learning — the correct declaration is below.';
            } else if (answered) {
                lock.textContent =
                    '🔒 ANSWER LOCKED — waiting for the global reveal.';
            } else if (
                missingFlameSubmitting
            ) {
                lock.textContent =
                    'Locking your Campfire answer…';
            } else if (!hasLease) {
                lock.textContent =
                    'Recover this controller before answering.';
            } else if (!answerOpen) {
                lock.textContent =
                    'Discuss first. Answer cards unlock after the Pulse.';
            } else {
                lock.textContent =
                    'Choose carefully: one official answer per Campfire.';
            }
        }

        if (reveal) {
            reveal.hidden =
                !question.revealed;
        }

        if (
            question.revealed
        ) {
            if (statement) {
                statement.textContent =
                    question.statement ||
                    question.answer ||
                    '';
            }

            if (reference) {
                reference.textContent =
                    question.reference ||
                    '';
            }
        }
    }

    function renderMissingFlameHost() {
        const panel =
            ensureMissingFlameHostUi();

        if (!panel) {
            return;
        }

        const canManage =
            managerPermission();

        panel.hidden =
            !(
                canManage &&
                state.challengeId
            );

        if (panel.hidden) {
            return;
        }

        const round =
            currentRound();

        const mission =
            missingFlameMission();

        const prepare =
            byId(
                'campfireChallengeMissingFlamePrepare'
            );

        const reveal =
            byId(
                'campfireChallengeMissingFlameReveal'
            );

        const next =
            byId(
                'campfireChallengeMissingFlameNext'
            );

        const status =
            byId(
                'campfireChallengeMissingFlameHostStatus'
            );

        const progress =
            byId(
                'campfireChallengeMissingFlameHostProgress'
            );

        const unfinishedRound =
            Boolean(
                round &&
                ![
                    'completed',
                    'cancelled'
                ].includes(
                    round.status
                )
            );

        if (
            !isMissingFlameRound(
                round
            )
        ) {
            if (progress) {
                progress.textContent =
                    'Mission 01';
            }

            if (status) {
                status.textContent =
                    unfinishedRound
                        ? 'Finish the current Challenge round before preparing Missing Flame.'
                        : 'Prepare the first playable Mission 01 round.';
            }

            if (prepare) {
                prepare.hidden =
                    false;

                prepare.disabled =
                    Boolean(
                        missingFlameHostBusy ||
                        unfinishedRound
                    );
            }

            if (reveal) {
                reveal.hidden =
                    true;
            }

            if (next) {
                next.hidden =
                    true;
            }

            return;
        }

        if (prepare) {
            prepare.hidden =
                true;
        }

        if (
            !mission ||
            !mission.question
        ) {
            if (progress) {
                progress.textContent =
                    'Ready';
            }

            if (status) {
                status.textContent =
                    'Assign 3–5 controllers per Campfire, then start the round.';
            }

            if (reveal) {
                reveal.hidden =
                    true;
            }

            if (next) {
                next.hidden =
                    true;
            }

            return;
        }

        const question =
            mission.question;

        const teams =
            Array.isArray(
                mission.teams
            )
                ? mission.teams
                : [];

        const answered =
            teams.filter(
                team =>
                    team.answered
            ).length;

        if (progress) {
            progress.textContent =
                `${question.question_number}/${question.question_total}`;
        }

        if (status) {
            if (
                mission.phase ===
                    'revealed'
            ) {
                status.textContent =
                    mission.ready_to_complete
                        ? `Final Flame revealed · ${answered}/${teams.length} Campfires answered. Complete the round when ready.`
                        : `Flame revealed · ${answered}/${teams.length} Campfires answered. Let everyone declare it together.`;
            } else if (
                missingFlameAnswerOpen(
                    mission
                )
            ) {
                status.textContent =
                    `Answers open · ${answered}/${teams.length} Campfires locked.`;
            } else {
                const seconds =
                    Math.max(
                        0,
                        Math.ceil(
                            missingFlamePulseRemainingMs(
                                mission
                            ) /
                            1000
                        )
                    );

                status.textContent =
                    `Campfire Pulse · ${seconds}s · ${answered}/${teams.length} locked.`;
            }
        }

        if (reveal) {
            reveal.hidden =
                Boolean(
                    question.revealed
                );

            reveal.disabled =
                Boolean(
                    missingFlameHostBusy
                );
        }

        if (next) {
            next.hidden =
                !Boolean(
                    mission.can_advance
                );

            next.disabled =
                Boolean(
                    missingFlameHostBusy ||
                    round.status !==
                        'active'
                );
        }
    }

    function renderMissingFlameProjectorChoices(
        question
    ) {
        const container =
            byId(
                'campfireChallengeMissingFlameProjectorChoices'
            );

        if (
            !container ||
            !question ||
            !Array.isArray(
                question.choices
            )
        ) {
            return;
        }

        const fingerprint =
            [
                question.id,
                question.revealed
                    ? 'revealed'
                    : 'hidden',
                ...question.choices
            ].join(
                '\u0001'
            );

        if (
            container.dataset
                .fingerprint ===
            fingerprint
        ) {
            return;
        }

        container.textContent =
            '';

        question.choices.forEach(
            (
                choice,
                index
            ) => {
                const item =
                    createMissionElement(
                        'div',
                        null,
                        'campfire-mission-projector__choice'
                    );

                if (
                    question.revealed &&
                    index ===
                        Number(
                            question
                                .correct_choice_index
                        )
                ) {
                    item.classList.add(
                        'campfire-mission-projector__choice--correct'
                    );
                }

                const number =
                    createMissionElement(
                        'span',
                        null,
                        'campfire-mission-projector__choice-number'
                    );

                number.textContent =
                    String(
                        index + 1
                    );

                const label =
                    createMissionElement(
                        'span',
                        null,
                        'campfire-mission-projector__choice-label'
                    );

                label.textContent =
                    choice;

                item.append(
                    number,
                    label
                );

                container.appendChild(
                    item
                );
            }
        );

        container.dataset
            .fingerprint =
            fingerprint;
    }

    function renderMissingFlameProjectorTeams(
        mission
    ) {
        const container =
            byId(
                'campfireChallengeMissingFlameProjectorTeams'
            );

        if (!container) {
            return;
        }

        container.textContent =
            '';

        const teams =
            Array.isArray(
                mission &&
                mission.teams
            )
                ? mission.teams
                : [];

        teams.forEach(
            team => {
                const item =
                    createMissionElement(
                        'div',
                        null,
                        'campfire-mission-projector__team'
                    );

                const name =
                    createMissionElement(
                        'strong',
                        null,
                        null
                    );

                name.textContent =
                    team.name ||
                    'Campfire';

                const stateNode =
                    createMissionElement(
                        'span',
                        null,
                        null
                    );

                if (
                    mission.phase ===
                        'revealed'
                ) {
                    if (!team.answered) {
                        stateNode.textContent =
                            'No answer';

                        item.dataset.state =
                            'missed';
                    } else if (
                        team.correct
                    ) {
                        stateNode.textContent =
                            `🔥 Correct +${Number(team.points_awarded || 0)}`;

                        item.dataset.state =
                            'correct';
                    } else {
                        stateNode.textContent =
                            'Keep learning';

                        item.dataset.state =
                            'wrong';
                    }
                } else if (
                    team.answered
                ) {
                    stateNode.textContent =
                        '🔒 Locked';

                    item.dataset.state =
                        'locked';
                } else {
                    stateNode.textContent =
                        'Thinking…';

                    item.dataset.state =
                        'thinking';
                }

                item.append(
                    name,
                    stateNode
                );

                container.appendChild(
                    item
                );
            }
        );
    }

    function renderMissingFlameProjector() {
        const panel =
            ensureMissingFlameProjectorUi();

        if (!panel) {
            return;
        }

        const round =
            currentRound();

        const mission =
            missingFlameMission();

        panel.hidden =
            !isMissingFlameRound(
                round
            );

        if (panel.hidden) {
            return;
        }

        const gameLabel =
            byId(
                'campfireChallengeProjectorGame'
            );

        if (gameLabel) {
            gameLabel.textContent =
                'Missing Flame · I Am a Child of God';
        }

        const stage =
            byId(
                'campfireChallengeMissingFlameProjectorStage'
            );

        const progress =
            byId(
                'campfireChallengeMissingFlameProjectorProgress'
            );

        const pulse =
            byId(
                'campfireChallengeMissingFlameProjectorPulse'
            );

        const audience =
            byId(
                'campfireChallengeMissingFlameProjectorAudience'
            );

        const prompt =
            byId(
                'campfireChallengeMissingFlameProjectorPrompt'
            );

        const reveal =
            byId(
                'campfireChallengeMissingFlameProjectorReveal'
            );

        const statement =
            byId(
                'campfireChallengeMissingFlameProjectorStatement'
            );

        const reference =
            byId(
                'campfireChallengeMissingFlameProjectorReference'
            );

        if (
            !mission ||
            !mission.question
        ) {
            if (stage) {
                stage.textContent =
                    'MISSION 01';
            }

            if (progress) {
                progress.textContent =
                    'GET READY';
            }

            if (pulse) {
                pulse.textContent =
                    '🔥';
            }

            if (audience) {
                audience.textContent =
                    'PASS THE FLAME';
            }

            if (prompt) {
                prompt.textContent =
                    'Representatives ready? The first Missing Flame begins when the host starts the round.';
            }

            const choices =
                byId(
                    'campfireChallengeMissingFlameProjectorChoices'
                );

            if (choices) {
                choices.textContent =
                    '';

                delete choices.dataset
                    .fingerprint;
            }

            renderMissingFlameProjectorTeams(
                mission ||
                {
                    teams:
                        (
                            state.snapshot &&
                            state.snapshot.teams
                        ) ||
                        []
                }
            );

            if (reveal) {
                reveal.hidden =
                    true;
            }

            return;
        }

        const question =
            mission.question;

        const remainingMs =
            missingFlamePulseRemainingMs(
                mission
            );

        const seconds =
            Math.max(
                0,
                Math.ceil(
                    remainingMs /
                    1000
                )
            );

        const answerOpen =
            missingFlameAnswerOpen(
                mission
            );

        if (stage) {
            stage.textContent =
                question.stage_title ||
                'I AM A CHILD OF GOD';
        }

        if (progress) {
            progress.textContent =
                `FLAME ${question.question_number} OF ${question.question_total}`;
        }

        if (pulse) {
            pulse.dataset.phase =
                mission.phase;

            if (
                mission.phase ===
                    'revealed'
            ) {
                pulse.textContent =
                    '🔥 REVEAL';
            } else if (
                !answerOpen
            ) {
                pulse.textContent =
                    `🔥 ${seconds}`;
            } else {
                pulse.textContent =
                    '🔥 LOCK IN';
            }
        }

        if (audience) {
            if (
                mission.phase ===
                    'revealed'
            ) {
                audience.textContent =
                    'EVERY CAMPFIRE — SAY IT TOGETHER!';
            } else if (
                !answerOpen
            ) {
                audience.textContent =
                    'CAMPFIRE PULSE — TALK WITH YOUR TEAM · RAISE 1–4 FINGERS';
            } else if (
                mission.all_teams_answered
            ) {
                audience.textContent =
                    'ALL CAMPFIRES LOCKED!';
            } else {
                audience.textContent =
                    'CONTROLLERS — LOCK ONE OFFICIAL CAMPFIRE ANSWER';
            }
        }

        if (prompt) {
            prompt.textContent =
                question.prompt ||
                '';
        }

        renderMissingFlameProjectorChoices(
            question
        );

        renderMissingFlameProjectorTeams(
            mission
        );

        if (reveal) {
            reveal.hidden =
                !question.revealed;
        }

        if (
            question.revealed
        ) {
            if (statement) {
                statement.textContent =
                    question.statement ||
                    question.answer ||
                    '';
            }

            if (reference) {
                reference.textContent =
                    question.reference ||
                    '';
            }
        }
    }


    /* ======================================================
     * PHASE 4B2C — MISSING FLAME MVP
     *
     * 5-second Campfire Pulse
     * + 30-second answer window
     * + official responder
     * + reveal results
     * + final winner presentation
     * ====================================================== */

    function missingFlameSnapshotTeam(
        missionTeam
    ) {
        const teams =
            state.snapshot &&
            Array.isArray(
                state.snapshot.teams
            )
                ? state.snapshot.teams
                : [];

        return (
            teams.find(
                team =>
                    Number(
                        team.campfire_id
                    ) ===
                    Number(
                        missionTeam &&
                        missionTeam.campfire_id
                    )
            ) ||
            null
        );
    }

    function missingFlameResponderName(
        missionTeam
    ) {
        const youthId =
            Number(
                missionTeam &&
                missionTeam
                    .responder_youth_id ||
                0
            );

        if (!youthId) {
            return '';
        }

        const snapshotTeam =
            missingFlameSnapshotTeam(
                missionTeam
            );

        if (!snapshotTeam) {
            return '';
        }

        const responder =
            projectorControllersForTeam(
                snapshotTeam
            )
                .find(
                    controller =>
                        Number(
                            controller.youth_id
                        ) ===
                        youthId
                );

        return responder
            ? controllerName(
                responder
            )
            : '';
    }

    function missingFlameChoiceLabel(
        mission,
        choiceIndex
    ) {
        const choices =
            mission &&
            mission.question &&
            Array.isArray(
                mission.question.choices
            )
                ? mission.question.choices
                : [];

        const choice =
            choices[
                Number(
                    choiceIndex
                )
            ];

        if (
            typeof choice ===
            'string'
        ) {
            return choice;
        }

        if (
            choice &&
            typeof choice ===
                'object'
        ) {
            return (
                choice.label ||
                choice.text ||
                choice.value ||
                choice.answer ||
                ''
            );
        }

        return '';
    }

    function ensureMissingFlameResultsUi() {
        let results =
            byId(
                'campfireChallengeMissingFlameResults'
            );

        if (results) {
            return results;
        }

        const panel =
            ensureMissingFlameProjectorUi();

        if (!panel) {
            return null;
        }

        results =
            document.createElement(
                'div'
            );

        results.id =
            'campfireChallengeMissingFlameResults';

        results.className =
            'campfire-mission-results';

        const reveal =
            byId(
                'campfireChallengeMissingFlameProjectorReveal'
            );

        if (reveal) {
            reveal.insertAdjacentElement(
                'beforebegin',
                results
            );
        } else {
            panel.appendChild(
                results
            );
        }

        return results;
    }

    function highlightMissingFlameResponderNames(
        mission
    ) {
        const generic =
            byId(
                'campfireChallengeProjectorTeams'
            );

        if (!generic) {
            return;
        }

        generic
            .querySelectorAll(
                '.campfire-projector-official-responder'
            )
            .forEach(
                node =>
                    node.classList.remove(
                        'campfire-projector-official-responder'
                    )
            );

        const teams =
            mission &&
            Array.isArray(
                mission.teams
            )
                ? mission.teams
                : [];

        teams.forEach(
            team => {
                if (!team.answered) {
                    return;
                }

                const name =
                    missingFlameResponderName(
                        team
                    );

                if (!name) {
                    return;
                }

                const matches =
                    Array.from(
                        generic.querySelectorAll(
                            '*'
                        )
                    )
                        .filter(
                            node =>
                                node.children.length ===
                                    0 &&
                                node.textContent
                                    .trim() ===
                                    name
                        );

                matches.forEach(
                    node =>
                        node.classList.add(
                            'campfire-projector-official-responder'
                        )
                );
            }
        );
    }

    function renderMissingFlameAnswerClock(
        mission
    ) {
        const pulseRemaining =
            missingFlamePulseRemainingMs(
                mission
            );

        const answerRemaining =
            missingFlameAnswerRemainingMs(
                mission
            );

        const seconds =
            Math.max(
                0,
                Math.ceil(
                    answerRemaining /
                    1000
                )
            );

        const projectorClock =
            byId(
                'campfireChallengeMissingFlameProjectorPulse'
            );

        if (
            projectorClock &&
            mission &&
            mission.phase !==
                'revealed' &&
            pulseRemaining <=
                0
        ) {
            projectorClock.dataset.phase =
                'answering';

            projectorClock.textContent =
                `⏱ ANSWER · ${seconds}s`;
        }

        const controller =
            byId(
                'campfireChallengeMissingFlameController'
            );

        if (!controller) {
            return;
        }

        let clock =
            controller.querySelector(
                '.campfire-mission-answer-clock'
            );

        if (!clock) {
            clock =
                document.createElement(
                    'div'
                );

            clock.className =
                'campfire-mission-answer-clock';

            controller.appendChild(
                clock
            );
        }

        clock.hidden =
            !mission ||
            mission.phase ===
                'revealed' ||
            pulseRemaining >
                0;

        if (!clock.hidden) {
            clock.textContent =
                answerRemaining >
                    0
                    ? `⏱ ANSWER WINDOW · ${seconds}s`
                    : '⏱ ANSWER WINDOW CLOSED';
        }

        if (
            mission &&
            mission.phase !==
                'revealed' &&
            pulseRemaining <=
                0 &&
            answerRemaining <=
                0
        ) {
            controller
                .querySelectorAll(
                    'button[data-choice-index]'
                )
                .forEach(
                    button => {
                        button.disabled =
                            true;
                    }
                );
        }
    }

    function renderMissingFlameResults(
        mission
    ) {
        const results =
            ensureMissingFlameResultsUi();

        if (!results) {
            return;
        }

        const teams =
            mission &&
            Array.isArray(
                mission.teams
            )
                ? mission.teams
                : [];

        if (
            !mission ||
            !mission.question ||
            teams.length ===
                0
        ) {
            results.replaceChildren();
            results.hidden =
                true;

            return;
        }

        results.hidden =
            false;

        const fingerprint =
            JSON.stringify(
                teams.map(
                    team => [
                        team.campfire_id,
                        team.name,
                        team.answered,
                        team.responder_youth_id ||
                            null,
                        mission.phase ===
                            'revealed'
                            ? team.choice_index
                            : null,
                        mission.phase ===
                            'revealed'
                            ? team.correct
                            : null
                    ]
                )
            );

        if (
            results.dataset.fingerprint ===
            fingerprint
        ) {
            return;
        }

        results.dataset.fingerprint =
            fingerprint;

        results.replaceChildren();

        teams.forEach(
            team => {
                const card =
                    document.createElement(
                        'article'
                    );

                card.className =
                    'campfire-mission-result';

                const title =
                    document.createElement(
                        'h4'
                    );

                title.textContent =
                    team.name ||
                    'Campfire';

                const responder =
                    document.createElement(
                        'div'
                    );

                responder.className =
                    'campfire-mission-result__responder';

                const responderName =
                    missingFlameResponderName(
                        team
                    );

                if (team.answered) {
                    responder.textContent =
                        responderName
                            ? `🔥 OFFICIAL RESPONDER · ${responderName}`
                            : '🔥 OFFICIAL ANSWER LOCKED';
                } else {
                    responder.textContent =
                        'Waiting for official answer…';
                }

                const answer =
                    document.createElement(
                        'div'
                    );

                answer.className =
                    'campfire-mission-result__answer';

                if (
                    mission.phase !==
                    'revealed'
                ) {
                    if (team.answered) {
                        card.classList.add(
                            'campfire-mission-result--locked'
                        );

                        answer.textContent =
                            'ANSWER LOCKED · Hidden until reveal';
                    } else {
                        answer.textContent =
                            'No answer locked yet';
                    }
                } else if (
                    !team.answered
                ) {
                    card.classList.add(
                        'campfire-mission-result--missed'
                    );

                    answer.textContent =
                        'NO ANSWER · 0 POINTS';
                } else {
                    const choiceIndex =
                        Number(
                            team.choice_index
                        );

                    const label =
                        missingFlameChoiceLabel(
                            mission,
                            choiceIndex
                        );

                    const selected =
                        `ANSWER ${choiceIndex + 1}` +
                        (
                            label
                                ? ` — ${label}`
                                : ''
                        );

                    if (
                        Boolean(
                            team.correct
                        )
                    ) {
                        card.classList.add(
                            'campfire-mission-result--correct'
                        );

                        answer.textContent =
                            `${selected} · ✓ CORRECT`;
                    } else {
                        card.classList.add(
                            'campfire-mission-result--wrong'
                        );

                        answer.textContent =
                            `${selected} · ✕ WRONG`;
                    }
                }

                card.append(
                    title,
                    responder,
                    answer
                );

                results.appendChild(
                    card
                );
            }
        );
    }

    function maybeTimeoutRevealMissingFlame(
        mission
    ) {
        if (
            !mission ||
            mission.phase ===
                'revealed'
        ) {
            return;
        }

        if (
            missingFlamePulseRemainingMs(
                mission
            ) >
            0
        ) {
            return;
        }

        if (
            missingFlameAnswerRemainingMs(
                mission
            ) >
            0
        ) {
            return;
        }

        const revealButton =
            byId(
                'campfireChallengeMissingFlameReveal'
            );

        if (
            !revealButton ||
            revealButton.hidden ||
            revealButton.disabled
        ) {
            return;
        }

        const round =
            currentRound();

        const key =
            `${Number(
                round &&
                round.id ||
                0
            )}:${Number(
                mission.question &&
                mission.question.question_number ||
                0
            )}`;

        if (
            state.missingFlameTimeoutRevealKey ===
            key
        ) {
            return;
        }

        state.missingFlameTimeoutRevealKey =
            key;

        Promise
            .resolve(
                revealMissingFlameQuestion()
            )
            .catch(
                () => {
                    if (
                        state.missingFlameTimeoutRevealKey ===
                        key
                    ) {
                        state.missingFlameTimeoutRevealKey =
                            null;
                    }
                }
            );
    }

    function ensureMissingFlameWinnerUi() {
        let winner =
            byId(
                'campfireChallengeMissingFlameWinner'
            );

        if (winner) {
            return winner;
        }

        const surface =
            projectorSurface();

        if (!surface) {
            return null;
        }

        winner =
            document.createElement(
                'section'
            );

        winner.id =
            'campfireChallengeMissingFlameWinner';

        winner.className =
            'campfire-mission-winner';

        winner.hidden =
            true;

        winner.innerHTML = `
            <div class="campfire-mission-winner__glow"></div>

            <div class="campfire-mission-winner__panel">
                <button
                    id="campfireChallengeMissingFlameWinnerClose"
                    class="campfire-mission-winner__close"
                    type="button"
                    aria-label="Close winner celebration"
                >
                    ✕ Close
                </button>

                <div class="campfire-mission-winner__eyebrow">
                    🔥 MISSING FLAME COMPLETE
                </div>

                <div class="campfire-mission-winner__trophy">
                    🏆
                </div>

                <div
                    id="campfireChallengeMissingFlameWinnerLabel"
                    class="campfire-mission-winner__label"
                ></div>

                <h2
                    id="campfireChallengeMissingFlameWinnerTitle"
                    class="campfire-mission-winner__title"
                ></h2>

                <p
                    id="campfireChallengeMissingFlameWinnerMessage"
                    class="campfire-mission-winner__message"
                ></p>

                <strong
                    id="campfireChallengeMissingFlameWinnerScore"
                    class="campfire-mission-winner__score"
                ></strong>

                <div
                    id="campfireChallengeMissingFlameWinnerStandings"
                    class="campfire-mission-winner__standings"
                ></div>
            </div>
        `;

        const closeButton =
            winner.querySelector(
                '#campfireChallengeMissingFlameWinnerClose'
            );

        closeButton?.addEventListener(
            'click',
            () => {
                const presentationKey =
                    winner.dataset.presentationKey ||
                    '';

                if (presentationKey) {
                    winner.dataset.dismissedPresentationKey =
                        presentationKey;
                }

                winner.hidden =
                    true;

                winner.classList.remove(
                    'is-visible'
                );

                byId(
                    'campfireChallengeProjectorClose'
                )?.focus();
            }
        );

        surface.appendChild(
            winner
        );

        return winner;
    }

    function missingFlameJoinedNames(
        names
    ) {
        if (
            names.length ===
            0
        ) {
            return 'Campfire';
        }

        if (
            names.length ===
            1
        ) {
            return names[0];
        }

        if (
            names.length ===
            2
        ) {
            return (
                `${names[0]} & ${names[1]}`
            );
        }

        return (
            names
                .slice(
                    0,
                    -1
                )
                .join(
                    ', '
                ) +
            ` & ${names[names.length - 1]}`
        );
    }

    function missingFlameFinalRevealElapsedMs(
        mission
    ) {
        const revealedAt =
            Number(
                mission &&
                mission.revealed_at_ms ||
                0
            );

        const generatedAt =
            Number(
                mission &&
                mission.generated_at_ms ||
                0
            );

        if (!revealedAt) {
            return 0;
        }

        const serverElapsed =
            Math.max(
                0,
                generatedAt -
                    revealedAt
            );

        const localElapsed =
            Math.max(
                0,
                Date.now() -
                    Number(
                        state.snapshotReceivedAtMs ||
                        Date.now()
                    )
            );

        return (
            serverElapsed +
            localElapsed
        );
    }

    function renderMissingFlameWinner(
        mission
    ) {
        const winner =
            ensureMissingFlameWinnerUi();

        if (!winner) {
            return;
        }

        const finalReveal =
            Boolean(
                mission &&
                mission.phase ===
                    'revealed' &&
                mission.final_question &&
                mission.revealed_at_ms
            );

        if (!finalReveal) {
            winner.hidden =
                true;

            winner.classList.remove(
                'is-visible'
            );

            delete winner.dataset
                .presentationKey;

            delete winner.dataset
                .dismissedPresentationKey;

            return;
        }

        if (
            missingFlameFinalRevealElapsedMs(
                mission
            ) <
            MISSING_FLAME_WINNER_DELAY_MS
        ) {
            winner.hidden =
                true;

            return;
        }

        const snapshotTeams =
            state.snapshot &&
            Array.isArray(
                state.snapshot.teams
            )
                ? state.snapshot.teams
                : [];

        if (
            snapshotTeams.length ===
            0
        ) {
            winner.hidden =
                true;

            return;
        }

        const standings =
            snapshotTeams
                .map(
                    team => ({
                        name:
                            team.name ||
                            'Campfire',

                        score:
                            Number(
                                team.score ||
                                0
                            )
                    })
                )
                .sort(
                    (
                        left,
                        right
                    ) =>
                        (
                            right.score -
                            left.score
                        ) ||
                        left.name.localeCompare(
                            right.name
                        )
                );

        const topScore =
            standings[0]
                .score;

        const winners =
            standings.filter(
                team =>
                    team.score ===
                    topScore
            );

        const names =
            winners.map(
                team =>
                    team.name
            );

        const tie =
            winners.length >
            1;

        const label =
            byId(
                'campfireChallengeMissingFlameWinnerLabel'
            );

        const title =
            byId(
                'campfireChallengeMissingFlameWinnerTitle'
            );

        const message =
            byId(
                'campfireChallengeMissingFlameWinnerMessage'
            );

        const score =
            byId(
                'campfireChallengeMissingFlameWinnerScore'
            );

        const list =
            byId(
                'campfireChallengeMissingFlameWinnerStandings'
            );

        if (
            !label ||
            !title ||
            !message ||
            !score ||
            !list
        ) {
            return;
        }

        if (tie) {
            label.textContent =
                '🏆 JOINT MISSING FLAME WINNERS';

            title.textContent =
                'IT’S A TIE!';

            message.textContent =
                `Congratulations, ${missingFlameJoinedNames(
                    names
                )}!`;

            score.textContent =
                `${topScore} POINTS EACH`;
        } else {
            label.textContent =
                '🏆 MISSING FLAME WINNER';

            title.textContent =
                `CONGRATULATIONS, ${names[0]}!`;

            message.textContent =
                `${names[0]} wins Missing Flame after all 10 questions.`;

            score.textContent =
                `${topScore} POINTS`;
        }

        list.replaceChildren();

        standings.forEach(
            (
                team,
                index
            ) => {
                const row =
                    document.createElement(
                        'div'
                    );

                row.className =
                    'campfire-mission-winner__standing';

                if (
                    team.score ===
                    topScore
                ) {
                    row.classList.add(
                        'campfire-mission-winner__standing--winner'
                    );
                }

                const place =
                    document.createElement(
                        'span'
                    );

                place.textContent =
                    team.score ===
                    topScore
                        ? '🏆'
                        : `#${index + 1}`;

                const name =
                    document.createElement(
                        'strong'
                    );

                name.textContent =
                    team.name;

                const points =
                    document.createElement(
                        'span'
                    );

                points.textContent =
                    `${team.score} pts`;

                row.append(
                    place,
                    name,
                    points
                );

                list.appendChild(
                    row
                );
            }
        );

        const presentationKey =
            `${mission.revealed_at_ms}:` +
            `${topScore}:` +
            names.join(
                '|'
            );

        if (
            winner.dataset
                .dismissedPresentationKey ===
            presentationKey
        ) {
            winner.hidden =
                true;

            winner.classList.remove(
                'is-visible'
            );

            return;
        }

        if (
            winner.dataset
                .dismissedPresentationKey &&
            winner.dataset
                .dismissedPresentationKey !==
                presentationKey
        ) {
            delete winner.dataset
                .dismissedPresentationKey;
        }

        winner.hidden =
            false;

        if (
            winner.dataset
                .presentationKey !==
            presentationKey
        ) {
            winner.dataset.presentationKey =
                presentationKey;

            winner.classList.remove(
                'is-visible'
            );

            void winner.offsetWidth;

            winner.classList.add(
                'is-visible'
            );
        }
    }

    function renderMissingFlameMvpPolish(
        mission
    ) {
        renderMissingFlameAnswerClock(
            mission
        );

        highlightMissingFlameResponderNames(
            mission
        );

        renderMissingFlameResults(
            mission
        );

        maybeTimeoutRevealMissingFlame(
            mission
        );

        renderMissingFlameWinner(
            mission
        );
    }

    function renderMissingFlameLive() {
        renderMissingFlameController();
        renderMissingFlameHost();
        renderMissingFlameProjector();

        renderMissingFlameMvpPolish(
            missingFlameMission()
        );
    }

    async function prepareMissingFlameRound() {
        if (
            missingFlameHostBusy
        ) {
            return;
        }

        const round =
            currentRound();

        if (
            round &&
            ![
                'completed',
                'cancelled'
            ].includes(
                round.status
            )
        ) {
            setFeedback(
                'Finish the current Challenge round first.',
                'error'
            );

            return;
        }

        missingFlameHostBusy =
            true;

        renderMissingFlameHost();

        try {
            setFeedback(
                'Preparing Missing Flame…'
            );

            const response =
                await emitAck(
                    'challenge:round:create',
                    {
                        game_key:
                            MISSING_FLAME_GAME_KEY,

                        duration_ms:
                            20 *
                            60 *
                            1000
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to prepare Missing Flame.'
                    )
                );
            }

            setFeedback(
                `Missing Flame Round ${response.round_number} prepared. Assign your representatives, then start.`,
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        } finally {
            missingFlameHostBusy =
                false;

            renderMissingFlameHost();
        }
    }

    async function submitMissingFlameChoice(
        choiceIndex
    ) {
        if (
            missingFlameSubmitting
        ) {
            return;
        }

        const round =
            currentRound();

        const mission =
            missingFlameMission();

        const assignment =
            myAssignment();

        if (
            !round ||
            !mission ||
            !mission.question ||
            !assignment
        ) {
            return;
        }

        if (
            !leaseAppearsUsable(
                assignment
            )
        ) {
            setFeedback(
                'Recover this controller before answering.',
                'error'
            );

            return;
        }

        const ownTeam =
            myMissingFlameTeam(
                mission,
                assignment
            );

        if (
            ownTeam &&
            ownTeam.answered
        ) {
            setFeedback(
                'Your Campfire already locked its answer.',
                'success'
            );

            return;
        }

        if (
            !missingFlameAnswerOpen(
                mission
            )
        ) {
            setFeedback(
                'Campfire Pulse is still active. Talk with your team first.',
                'error'
            );

            return;
        }

        missingFlameSubmitting =
            true;

        renderMissingFlameController();

        try {
            const leasePayload =
                currentLeasePayload(
                    assignment
                );

            const response =
                await emitAck(
                    'challenge:mission01:missing-flame:submit',
                    {
                        round_id:
                            round.id,

                        choice_index:
                            choiceIndex,

                        ...leasePayload
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to lock your Campfire answer.'
                    )
                );
            }

            setFeedback(
                response.duplicate
                    ? 'Your Campfire answer was already locked.'
                    : '🔒 Answer locked! Keep it secret until the global reveal.',
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        } finally {
            missingFlameSubmitting =
                false;

            renderMissingFlameController();
        }
    }

    async function revealMissingFlameQuestion() {
        if (
            missingFlameHostBusy
        ) {
            return;
        }

        const round =
            currentRound();

        if (
            !isMissingFlameRound(
                round
            )
        ) {
            return;
        }

        missingFlameHostBusy =
            true;

        renderMissingFlameHost();

        try {
            const response =
                await emitAck(
                    'challenge:mission01:missing-flame:reveal',
                    {
                        round_id:
                            round.id
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to reveal the Flame.'
                    )
                );
            }

            setFeedback(
                '🔥 Flame revealed. Say the declaration together!',
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        } finally {
            missingFlameHostBusy =
                false;

            renderMissingFlameHost();
        }
    }

    async function advanceMissingFlameQuestion() {
        if (
            missingFlameHostBusy
        ) {
            return;
        }

        const round =
            currentRound();

        const mission =
            missingFlameMission();

        if (
            !round ||
            !mission ||
            !mission.can_advance
        ) {
            return;
        }

        missingFlameHostBusy =
            true;

        renderMissingFlameHost();

        try {
            const response =
                await emitAck(
                    'challenge:mission01:missing-flame:next',
                    {
                        round_id:
                            round.id
                    }
                );

            if (!response.success) {
                throw new Error(
                    socketErrorMessage(
                        response,
                        'Unable to move to the next Flame.'
                    )
                );
            }

            setFeedback(
                `🔥 Flame ${response.question_number} ready — Campfire Pulse!`,
                'success'
            );
        } catch (error) {
            setFeedback(
                error.message,
                'error'
            );
        } finally {
            missingFlameHostBusy =
                false;

            renderMissingFlameHost();
        }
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

        if (
            !consoleNode ||
            !stateNode ||
            !stateTitle ||
            !stateDetail ||
            !claim ||
            !recover ||
            !release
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

    }

    // EVENT_READINESS_LIVE_ABORT_20260927
    function renderAbortCurrentControl() {
        const button =
            byId(
                'campfireChallengeAbortCurrent'
            );

        if (!button) {
            return;
        }

        const challengeStatus =
            state.snapshot &&
            state.snapshot.challenge &&
            state.snapshot.challenge.status
                ? state.snapshot.challenge.status
                : null;

        const canManage =
            Boolean(
                state.challengeId &&
                state.snapshot &&
                managerPermission()
            );

        button.hidden =
            !canManage ||
            [
                'completed',
                'cancelled'
            ].includes(
                challengeStatus
            );

        if (button.hidden) {
            button.disabled =
                false;
        }
    }

    function clearAbortedChallengeState(
        challengeId
    ) {
        const id =
            Number(
                challengeId
            ) ||
            null;

        if (id) {
            try {
                root.sessionStorage
                    .removeItem(
                        leaseStorageKey(
                            id
                        )
                    );
            } catch (error) {
                // In-memory cleanup remains authoritative
                // for this browser session.
            }
        }

        state.lease =
            null;

        state.lobby =
            null;

        state.challengeId =
            null;

        state.snapshot =
            null;

        state.controllerIdentity.clear();

        state.snapshotReceivedAtMs =
            0;

        disconnectSocket();

        renderSnapshot();

        const abortButton =
            byId(
                'campfireChallengeAbortCurrent'
            );

        if (abortButton) {
            abortButton.hidden =
                true;

            abortButton.disabled =
                false;
        }
    }

    async function abortCurrentChallenge() {
        const button =
            byId(
                'campfireChallengeAbortCurrent'
            );

        const challengeId =
            Number(
                state.challengeId
            ) ||
            null;

        const canManage =
            Boolean(
                challengeId &&
                managerPermission()
            );

        if (!canManage) {
            setFeedback(
                'Abort & Reset requires host edit permission.',
                'error'
            );

            return;
        }

        const confirmed =
            root.confirm(
                'Abort this Challenge?\n\nCurrent lobby/round progress will be ended and this Challenge will be removed from the active event. Campfire membership and Life Points will not be changed.'
            );

        if (!confirmed) {
            return;
        }

        if (button) {
            button.disabled =
                true;
        }

        setFeedback(
            'Aborting Challenge and resetting the live event…'
        );

        try {
            await requestJson(
                `/api/admin/campfire-challenges/${challengeId}/abort`,
                {
                    method:
                        'POST'
                }
            );

            clearAbortedChallengeState(
                challengeId
            );

            setFeedback(
                'Challenge aborted. A new Challenge can be opened now.',
                'success'
            );

            root.setTimeout(
                () =>
                    discoverLobby({
                        silent:
                            true
                    }),
                100
            );
        } catch (error) {
            if (button) {
                button.disabled =
                    false;
            }

            setFeedback(
                error.message ||
                    'Unable to abort this Challenge safely.',
                'error'
            );
        }
    }

    function renderSnapshot() {
        if (
            root.V10Expansion &&
            typeof root.V10Expansion
                .updateCampfireChallengeSummary ===
                'function'
        ) {
            root.V10Expansion
                .updateCampfireChallengeSummary({
                    snapshot:
                        state.snapshot || null
                });
        }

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
        renderMissingFlameLive();

        if (
            root.CampfireCarryFlame &&
            typeof root.CampfireCarryFlame.render ===
                'function'
        ) {
            const assignment =
                myAssignment();

            root.CampfireCarryFlame.render({
                snapshot:
                    state.snapshot,

                connected:
                    state.connected,

                assignment,

                leasePayload:
                    leaseAppearsUsable(
                        assignment
                    )
                        ? currentLeasePayload(
                            assignment
                        )
                        : null,

                emitAck,
                setFeedback,
                projectorOpen:
                    state.projectorOpen
            });
        }

        renderAbortCurrentControl();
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

        const incomingControllers = Array.isArray(envelope.snapshot.controllers)
            ? envelope.snapshot.controllers
            : [];

        const roundId = Number(envelope.snapshot.round?.id || 0);
        const previousRoundId = Number(state.snapshot?.round?.id || 0);
        if (roundId && previousRoundId && roundId !== previousRoundId) state.controllerIdentity.clear();

        for (const controller of incomingControllers) {
            const key = String(controller.id || '');
            if (!key) continue;
            const previous = state.controllerIdentity.get(key) || {};
            state.controllerIdentity.set(key, {
                name: controller.name ?? previous.name ?? '',
                profile_picture: controller.profile_picture ?? previous.profile_picture ?? null,
                campfire_name: controller.campfire_name ?? previous.campfire_name ?? ''
            });
        }

        const controllers = incomingControllers.map(controller => ({
            ...state.controllerIdentity.get(String(controller.id || '')),
            ...controller
        }));

        state.snapshot =
            {
                ...envelope.snapshot,

                controllers,

                can_manage:
                    Boolean(
                        canManage
                    )
            };

        if (
            state.lease &&
            !controllers.some(
                controller =>
                    Number(controller.id) ===
                    Number(state.lease.assignment_id)
            )
        ) {
            clearLease();
        }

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

        socket.on(
            'challenge:lobby-message-changed',
            payload => {
                root.dispatchEvent(
                    new CustomEvent(
                        'campfire-challenge:lobby-message-changed',
                        {
                            detail: payload || {}
                        }
                    )
                );
            }
        );

        socket.on(
            'challenge:mission02:carry-flame:quick-signal',
            payload => root.CampfireCarryFlame?.receiveQuickSignal?.(payload)
        );

        socket.on(
            'challenge:aborted',
            payload => {
                const abortedChallengeId =
                    Number(
                        payload &&
                        payload.challenge_id
                    ) ||
                    null;

                if (
                    !abortedChallengeId ||
                    abortedChallengeId !==
                        Number(
                            state.challengeId
                        )
                ) {
                    return;
                }

                clearAbortedChallengeState(
                    abortedChallengeId
                );

                setFeedback(
                    'This Challenge was aborted. Waiting for the next Challenge.',
                    'success'
                );

                root.setTimeout(
                    () =>
                        discoverLobby({
                            silent:
                                true
                        }),
                    100
                );
            }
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
                    () => {
                        renderTimer();
                        renderMissingFlameLive();
                    },
                    250
                );
        }
    }

    function bind() {
        byId(
            'campfireChallengeAbortCurrent'
        )?.addEventListener(
            'click',
            abortCurrentChallenge
        );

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
