'use strict';

(function initializeCampfireChallengeUI(root) {
    const POLL_INTERVAL_MS = 5000;
    const HEARTBEAT_INTERVAL_MS = 20000;

    const state = {
        eligibleCampfires: [],
        challenges: [],
        loaded: false,
        loading: false,

        currentLobby: null,
        lobbyLoading: false,
        lobbyPollTimer: null,
        heartbeatTimer: null,
        chatChallengeId: null,
        chatKnownMessageIds: new Set(),
        chatUnreadMessageIds: new Set(),
        chatRefreshPending: false,
        chatUnreadCount: 0
    };

    const byId = id =>
        document.getElementById(id);

    const canAccess = () =>
        typeof root.hasPerm === 'function' &&
        root.hasPerm('access_discipleship');

    const canCreate = () =>
        canAccess() &&
        root.hasPerm('add_entries');

    const canEdit = () =>
        canAccess() &&
        root.hasPerm('edit_entries');

    const canManage = () =>
        canCreate() || canEdit();

    async function readJson(response) {
        try {
            return await response.json();
        } catch (error) {
            return {};
        }
    }

    async function requestJson(
        url,
        options = {}
    ) {
        const config = {
            ...options,
            headers: {
                Accept: 'application/json',
                ...(options.body
                    ? {
                        'Content-Type':
                            'application/json'
                    }
                    : {}),
                ...(options.headers || {})
            }
        };

        const response =
            await fetch(
                url,
                config
            );

        const data =
            await readJson(response);

        if (
            !response.ok ||
            data.success === false
        ) {
            const error =
                new Error(
                    data.error ||
                    'Unable to complete the request.'
                );

            error.code =
                data.code || null;

            error.status =
                response.status;

            throw error;
        }

        return data;
    }

    function setStatus(
        message,
        isError = false
    ) {
        const node =
            byId(
                'campfireChallengeSelectionStatus'
            );

        if (!node) return;

        node.textContent =
            message || '';

        node.classList.toggle(
            'campfire-challenge-status--error',
            isError
        );
    }

    function setJoinStatus(
        message,
        isError = false
    ) {
        const node =
            byId(
                'campfireChallengeJoinStatus'
            );

        if (!node) return;

        node.textContent =
            message || '';

        node.classList.toggle(
            'campfire-challenge-status--error',
            isError
        );
    }

    function challengePanelVisible() {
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

    function selectedIds() {
        return Array.from(
            document.querySelectorAll(
                '[name="campfire_challenge_campfire"]:checked'
            )
        )
            .map(input =>
                Number(input.value)
            )
            .filter(
                Number.isSafeInteger
            );
    }

    function refreshSelectionState() {
        const selected =
            selectedIds();

        const count =
            byId(
                'campfireChallengeSelectedCount'
            );

        const submit =
            byId(
                'campfireChallengeSubmit'
            );

        const title =
            byId(
                'campfireChallengeTitle'
            );

        const titleValid =
            Boolean(
                title &&
                title.value.trim().length >= 3 &&
                title.value.trim().length <= 120
            );

        if (count) {
            count.textContent =
                String(selected.length);
        }

        document
            .querySelectorAll(
                '[name="campfire_challenge_campfire"]'
            )
            .forEach(input => {
                input.disabled =
                    !input.checked &&
                    selected.length >= 5;
            });

        if (submit) {
            const editing =
                Boolean(
                    byId(
                        'campfireChallengeId'
                    )?.value
                );

            const permitted =
                editing
                    ? canEdit()
                    : canCreate();

            submit.disabled =
                !permitted ||
                selected.length < 2 ||
                selected.length > 5 ||
                !titleValid;
        }

        if (selected.length > 5) {
            setStatus(
                'Select no more than five Campfires.',
                true
            );
        } else if (
            selected.length === 1
        ) {
            setStatus(
                'Select at least one more Campfire.'
            );
        } else if (
            selected.length >= 2
        ) {
            setStatus(
                `${selected.length} eligible Campfires selected.`
            );
        } else {
            setStatus(
                'Select 2–5 eligible Campfires.'
            );
        }
    }

    function createCampfireOption(
        campfire
    ) {
        const label =
            document.createElement(
                'label'
            );

        label.className =
            'campfire-challenge-option';

        const input =
            document.createElement(
                'input'
            );

        input.type =
            'checkbox';

        input.name =
            'campfire_challenge_campfire';

        input.value =
            String(campfire.id);

        input.addEventListener(
            'change',
            refreshSelectionState
        );

        const details =
            document.createElement(
                'span'
            );

        details.className =
            'campfire-challenge-option-details';

        const name =
            document.createElement(
                'strong'
            );

        name.textContent =
            campfire.name ||
            'Campfire';

        const meta =
            document.createElement(
                'small'
            );

        const members =
            Number(
                campfire.member_count
            ) || 0;

        meta.textContent =
            `${members} approved ${
                members === 1
                    ? 'member'
                    : 'members'
            }`;

        details.append(
            name,
            meta
        );

        label.append(
            input,
            details
        );

        return label;
    }

    function renderEligibleCampfires() {
        const container =
            byId(
                'campfireChallengeCampfireList'
            );

        if (!container) return;

        container.replaceChildren();

        if (
            state.eligibleCampfires
                .length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-challenge-empty';

            empty.textContent =
                'No Campfires are enabled for Games yet. Enable at least two from each Campfire’s Admin dashboard.';

            container.appendChild(
                empty
            );

            refreshSelectionState();

            return;
        }

        state.eligibleCampfires.forEach(
            campfire =>
                container.appendChild(
                    createCampfireOption(
                        campfire
                    )
                )
        );

        refreshSelectionState();
    }

    async function setLobbyState(
        challenge,
        action
    ) {
        if (!canEdit()) {
            setStatus(
                'Opening or closing a lobby requires edit permission.',
                true
            );

            return;
        }

        const endpoint =
            `/api/admin/campfire-challenges/${challenge.id}/lobby/${action}`;

        setStatus(
            action === 'open'
                ? 'Opening Challenge lobby…'
                : 'Closing Challenge lobby…'
        );

        try {
            await requestJson(
                endpoint,
                {
                    method: 'POST'
                }
            );

            setStatus(
                action === 'open'
                    ? 'Challenge lobby opened.'
                    : 'Challenge lobby closed.'
            );

            await Promise.all([
                loadChallenges(),
                loadLobby({
                    silent: true
                })
            ]);
        } catch (error) {
            setStatus(
                error.message ||
                    'Unable to update the lobby.',
                true
            );
        }
    }

    // EVENT_READINESS_ABORT_RESET_20260927
    async function abortChallengeAndReset(
        challenge
    ) {
        if (!canEdit()) {
            setStatus(
                'Aborting a Challenge requires edit permission.',
                true
            );

            return;
        }

        if (
            !challenge ||
            !challenge.id
        ) {
            setStatus(
                'Unable to identify the Challenge to abort.',
                true
            );

            return;
        }

        const confirmed =
            window.confirm(
                'Abort this Challenge?\n\nCurrent lobby/round progress will be ended and this Challenge will be removed from the active event. Campfire membership and Life Points will not be changed.'
            );

        if (!confirmed) {
            return;
        }

        setStatus(
            'Aborting Challenge and resetting the event…'
        );

        try {
            await requestJson(
                `/api/admin/campfire-challenges/${challenge.id}/abort`,
                {
                    method:
                        'POST'
                }
            );

            resetForm();

            await Promise.all([
                loadChallenges(),
                loadLobby({
                    silent:
                        true
                })
            ]);

            setStatus(
                'Challenge aborted. You can create or open a new Challenge now.'
            );
        } catch (error) {
            setStatus(
                error.message ||
                    'Unable to abort this Challenge safely.',
                true
            );
        }
    }

    function createChallengeCard(
        challenge
    ) {
        const article =
            document.createElement(
                'article'
            );

        article.className =
            'campfire-challenge-list-item';

        const heading =
            document.createElement(
                'div'
            );

        const title =
            document.createElement(
                'h4'
            );

        title.textContent =
            challenge.title;

        const meta =
            document.createElement(
                'p'
            );

        meta.textContent =
            `${challenge.team_count} participating Campfires · ${challenge.status}`;

        heading.append(
            title,
            meta
        );

        article.appendChild(
            heading
        );

        const actions =
            document.createElement(
                'div'
            );

        actions.className =
            'campfire-challenge-list-actions';

        if (
            canEdit() &&
            challenge.status ===
                'setup'
        ) {
            const edit =
                document.createElement(
                    'button'
                );

            edit.type =
                'button';

            edit.className =
                'btn btn-outline btn-sm';

            edit.textContent =
                'Edit setup';

            edit.addEventListener(
                'click',
                () =>
                    editChallenge(
                        challenge.id
                    )
            );

            actions.appendChild(
                edit
            );
        }

        if (
            canEdit() &&
            [
                'setup',
                'lobby_closed'
            ].includes(
                challenge.status
            )
        ) {
            const open =
                document.createElement(
                    'button'
                );

            open.type =
                'button';

            open.className =
                'btn btn-primary btn-sm';

            open.textContent =
                'Open lobby';

            open.addEventListener(
                'click',
                () =>
                    setLobbyState(
                        challenge,
                        'open'
                    )
            );

            actions.appendChild(
                open
            );
        }

        if (
            canEdit() &&
            challenge.status ===
                'lobby_open'
        ) {
            const close =
                document.createElement(
                    'button'
                );

            close.type =
                'button';

            close.className =
                'btn btn-outline btn-sm';

            close.textContent =
                'Close lobby';

            close.addEventListener(
                'click',
                () =>
                    setLobbyState(
                        challenge,
                        'close'
                    )
            );

            actions.appendChild(
                close
            );
        }

        if (
            canEdit() &&
            [
                'setup',
                'lobby_open',
                'lobby_closed'
            ].includes(
                challenge.status
            )
        ) {
            const abort =
                document.createElement(
                    'button'
                );

            abort.type =
                'button';

            abort.className =
                'btn btn-danger btn-sm';

            abort.textContent =
                'Abort & Reset';

            abort.addEventListener(
                'click',
                () =>
                    abortChallengeAndReset(
                        challenge
                    )
            );

            actions.appendChild(
                abort
            );
        }

        if (actions.children.length) {
            article.appendChild(
                actions
            );
        }

        return article;
    }

    function renderChallenges() {
        const container =
            byId(
                'campfireChallengeList'
            );

        if (!container) return;

        container.replaceChildren();

        if (
            state.challenges
                .length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-challenge-empty';

            empty.textContent =
                'No Campfire Challenges have been created.';

            container.appendChild(
                empty
            );

            return;
        }

        state.challenges.forEach(
            challenge =>
                container.appendChild(
                    createChallengeCard(
                        challenge
                    )
                )
        );
    }

    async function loadEligibleCampfires() {
        const data =
            await requestJson(
                '/api/admin/campfire-challenges/eligible-campfires'
            );

        if (
            !Array.isArray(
                data.campfires
            )
        ) {
            throw new Error(
                'Unable to load eligible Campfires.'
            );
        }

        state.eligibleCampfires =
            data.campfires;

        renderEligibleCampfires();
    }

    async function loadChallenges() {
        const list =
            byId(
                'campfireChallengeList'
            );

        if (list) {
            list.replaceChildren();

            const loading =
                document.createElement(
                    'p'
                );

            loading.className =
                'campfire-challenge-empty';

            loading.textContent =
                'Loading Challenges…';

            list.appendChild(
                loading
            );
        }

        const data =
            await requestJson(
                '/api/admin/campfire-challenges'
            );

        if (
            !Array.isArray(
                data.challenges
            )
        ) {
            throw new Error(
                'Unable to load Challenges.'
            );
        }

        state.challenges =
            data.challenges;

        renderChallenges();
    }

    function resetForm() {
        const form =
            byId(
                'campfireChallengeForm'
            );

        if (form) {
            form.reset();
        }

        const id =
            byId(
                'campfireChallengeId'
            );

        const formTitle =
            byId(
                'campfireChallengeFormTitle'
            );

        const cancel =
            byId(
                'campfireChallengeCancelEdit'
            );

        const submit =
            byId(
                'campfireChallengeSubmit'
            );

        if (id) {
            id.value = '';
        }

        if (formTitle) {
            formTitle.textContent =
                'Create Challenge';
        }

        if (cancel) {
            cancel.hidden = true;
        }

        if (submit) {
            submit.textContent =
                'Create Challenge';
        }

        refreshSelectionState();
    }

    async function editChallenge(id) {
        setStatus(
            'Loading Challenge setup…'
        );

        try {
            const data =
                await requestJson(
                    `/api/admin/campfire-challenges/${id}`
                );

            if (!data.challenge) {
                throw new Error(
                    'Unable to load Challenge.'
                );
            }

            const challenge =
                data.challenge;

            byId(
                'campfireChallengeId'
            ).value =
                String(challenge.id);

            byId(
                'campfireChallengeTitle'
            ).value =
                challenge.title;

            byId(
                'campfireChallengeFormTitle'
            ).textContent =
                'Edit Challenge Setup';

            byId(
                'campfireChallengeCancelEdit'
            ).hidden =
                false;

            byId(
                'campfireChallengeSubmit'
            ).textContent =
                'Save Setup';

            const teamIds =
                new Set(
                    challenge.teams.map(
                        team =>
                            Number(
                                team.campfire_id
                            )
                    )
                );

            document
                .querySelectorAll(
                    '[name="campfire_challenge_campfire"]'
                )
                .forEach(input => {
                    input.checked =
                        teamIds.has(
                            Number(
                                input.value
                            )
                        );
                });

            refreshSelectionState();

            byId(
                'campfireChallengeTitle'
            ).focus();
        } catch (error) {
            setStatus(
                error.message ||
                    'Unable to load Challenge.',
                true
            );
        }
    }

    async function submitChallenge(
        event
    ) {
        event.preventDefault();

        const id =
            byId(
                'campfireChallengeId'
            ).value;

        const payload = {
            title:
                byId(
                    'campfireChallengeTitle'
                ).value.trim(),
            campfire_ids:
                selectedIds()
        };

        if (
            payload.title.length < 3 ||
            payload.title.length > 120
        ) {
            setStatus(
                'Challenge title must be 3–120 characters.',
                true
            );

            return;
        }

        if (
            payload.campfire_ids.length <
                2 ||
            payload.campfire_ids.length >
                5
        ) {
            setStatus(
                'Select 2–5 eligible Campfires.',
                true
            );

            return;
        }

        const submit =
            byId(
                'campfireChallengeSubmit'
            );

        submit.disabled =
            true;

        setStatus(
            id
                ? 'Saving Challenge setup…'
                : 'Creating Challenge…'
        );

        try {
            await requestJson(
                id
                    ? `/api/admin/campfire-challenges/${id}`
                    : '/api/admin/campfire-challenges',
                {
                    method:
                        id
                            ? 'PUT'
                            : 'POST',
                    body:
                        JSON.stringify(
                            payload
                        )
                }
            );

            resetForm();

            setStatus(
                id
                    ? 'Challenge setup updated.'
                    : 'Challenge created in setup state.'
            );

            await loadChallenges();
        } catch (error) {
            setStatus(
                error.message ||
                    'Unable to save Challenge.',
                true
            );

            refreshSelectionState();
        }
    }

    function campfireName(
        campfireId,
        lobby = state.currentLobby
    ) {
        if (!lobby) {
            return 'Campfire';
        }

        const allCampfires = [
            ...(lobby.teams || []),
            ...(lobby.eligible_campfires || [])
        ];

        const match =
            allCampfires.find(
                item =>
                    Number(
                        item.campfire_id ??
                            item.id
                    ) ===
                    Number(
                        campfireId
                    )
            );

        return match?.name ||
            match?.campfire_name ||
            'Campfire';
    }

    function renderJoinControls(
        lobby
    ) {
        const joinPanel =
            byId(
                'campfireChallengeJoinPanel'
            );

        const joinChoice =
            byId(
                'campfireChallengeJoinChoice'
            );

        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        const select =
            byId(
                'campfireChallengeJoinCampfire'
            );

        const readyButton =
            byId(
                'campfireChallengeReady'
            );

        const myCampfire =
            byId(
                'campfireChallengeMyCampfire'
            );

        if (
            !joinPanel ||
            !joinChoice ||
            !memberControls ||
            !select ||
            !readyButton ||
            !myCampfire
        ) {
            return;
        }

        const eligible =
            Array.isArray(
                lobby.eligible_campfires
            )
                ? lobby.eligible_campfires
                : [];

        if (lobby.me) {
            joinPanel.hidden =
                false;

            joinChoice.hidden =
                true;

            memberControls.hidden =
                false;

            myCampfire.textContent =
                campfireName(
                    lobby.me.campfire_id,
                    lobby
                );

            readyButton.textContent =
                lobby.me.ready
                    ? '✓ Ready'
                    : "I'm Ready";

            readyButton.classList.toggle(
                'btn-primary',
                !lobby.me.ready
            );

            readyButton.classList.toggle(
                'btn-success',
                Boolean(
                    lobby.me.ready
                )
            );

            setJoinStatus(
                lobby.me.ready
                    ? 'You are ready. Stay nearby while your Campfire gathers.'
                    : 'You joined the lobby. Mark Ready when you are set.'
            );

            return;
        }

        memberControls.hidden =
            true;

        select.replaceChildren();

        eligible.forEach(
            campfire => {
                const option =
                    document.createElement(
                        'option'
                    );

                option.value =
                    String(
                        campfire.id
                    );

                option.textContent =
                    campfire.name ||
                    'Campfire';

                select.appendChild(
                    option
                );
            }
        );

        if (eligible.length > 0) {
            joinPanel.hidden =
                false;

            joinChoice.hidden =
                false;

            select.hidden =
                eligible.length === 1;

            const label =
                document.querySelector(
                    'label[for="campfireChallengeJoinCampfire"]'
                );

            if (label) {
                label.hidden =
                    eligible.length === 1;
            }

            if (
                eligible.length === 1
            ) {
                setJoinStatus(
                    `Join as ${eligible[0].name}.`
                );
            } else {
                setJoinStatus(
                    'Choose which participating Campfire you are representing for this Challenge.'
                );
            }

            return;
        }

        joinChoice.hidden =
            true;

        if (lobby.can_manage) {
            joinPanel.hidden =
                true;

            setJoinStatus('');

            return;
        }

        joinPanel.hidden =
            false;

        setJoinStatus(
            'Your account is not linked to a participating Campfire for this Challenge.',
            true
        );
    }

    function renderRoster(
        lobby
    ) {
        const container =
            byId(
                'campfireChallengeRoster'
            );

        const onlineNode =
            byId(
                'campfireChallengeOnlineCount'
            );

        const onlineSummary =
            byId(
                'campfireChallengeOnlineSummary'
            );

        const participantCount =
            byId(
                'campfireChallengeParticipantCount'
            );

        if (!container) return;

        container.replaceChildren();

        const participants =
            Array.isArray(
                lobby.participants
            )
                ? lobby.participants
                : [];

        const onlineCount =
            participants.filter(
                participant =>
                    participant.online
            ).length;

        if (onlineNode) {
            onlineNode.textContent =
                `${onlineCount} online`;
        }

        if (onlineSummary) {
            onlineSummary.textContent =
                String(onlineCount);
        }

        if (participantCount) {
            participantCount.textContent =
                String(participants.length);
        }

        const teams =
            Array.isArray(
                lobby.teams
            )
                ? lobby.teams
                : [];

        if (
            participants.length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-challenge-empty';

            empty.textContent =
                'Waiting for members to join.';

            container.appendChild(
                empty
            );

            return;
        }

        teams.forEach(team => {
            const teamMembers =
                participants.filter(
                    participant =>
                        Number(
                            participant.campfire_id
                        ) ===
                        Number(
                            team.campfire_id
                        )
                );

            if (
                teamMembers.length === 0
            ) {
                return;
            }

            const section =
                document.createElement(
                    'section'
                );

            section.className =
                'campfire-challenge-roster-team';

            const heading =
                document.createElement(
                    'div'
                );

            heading.className =
                'campfire-challenge-roster-team-heading';

            const name =
                document.createElement(
                    'strong'
                );

            name.textContent =
                team.name ||
                'Campfire';

            const summary =
                document.createElement(
                    'small'
                );

            summary.textContent =
                `${team.online_count || 0} online · ${team.ready_count || 0}/${team.joined_count || teamMembers.length} ready`;

            heading.append(
                name,
                summary
            );

            section.appendChild(
                heading
            );

            teamMembers.forEach(
                participant => {
                    const row =
                        document.createElement(
                            'div'
                        );

                    row.className =
                        'campfire-challenge-roster-member';

                    const avatar =
                        document.createElement(
                            'div'
                        );

                    avatar.className =
                        'campfire-challenge-roster-avatar';

                    if (
                        participant.profile_picture
                    ) {
                        const image =
                            document.createElement(
                                'img'
                            );

                        image.src =
                            participant.profile_picture;

                        image.alt =
                            '';

                        avatar.appendChild(
                            image
                        );
                    } else {
                        avatar.textContent =
                            String(
                                participant.name ||
                                    '?'
                            )
                                .trim()
                                .slice(0, 1)
                                .toUpperCase();
                    }

                    const details =
                        document.createElement(
                            'div'
                        );

                    details.className =
                        'campfire-challenge-roster-member-copy';

                    const memberName =
                        document.createElement(
                            'strong'
                        );

                    memberName.textContent =
                        participant.name ||
                        'Member';

                    const stateLine =
                        document.createElement(
                            'small'
                        );

                    stateLine.textContent =
                        `${participant.online ? '● Online' : '○ Away'} · ${participant.ready ? '✓ Ready' : 'Not ready'}`;

                    details.append(
                        memberName,
                        stateLine
                    );

                    row.append(
                        avatar,
                        details
                    );

                    section.appendChild(
                        row
                    );
                }
            );

            container.appendChild(
                section
            );
        });
    }


    // CAMPFIRE_CHALLENGE_CHAT_SOCIAL_V1
    const CAMPFIRE_CHALLENGE_CHAT_REACTIONS =
        Object.freeze(
            [
            "❤️",
            "👍",
            "😂",
            "🙏",
            "🔥"
        ]
        );

    function parseLobbyMessageReactions(
        value
    ) {
        if (
            value &&
            typeof value === 'object' &&
            !Array.isArray(value)
        ) {
            return value;
        }

        if (typeof value !== 'string') {
            return {};
        }

        try {
            const parsed =
                JSON.parse(value);

            return (
                parsed &&
                typeof parsed === 'object' &&
                !Array.isArray(parsed)
            )
                ? parsed
                : {};
        } catch (error) {
            return {};
        }
    }

    function lobbyReactionEntries(
        value
    ) {
        const reactions =
            parseLobbyMessageReactions(
                value
            );

        return Object.keys(reactions)
            .map(emoji => {
                const stored =
                    reactions[emoji];

                const count =
                    Array.isArray(stored)
                        ? stored.length
                        : Number(stored) || 0;

                return {
                    emoji,
                    count
                };
            })
            .filter(
                item =>
                    item.count > 0
            );
    }

    function safeLobbyAvatarSource(
        value
    ) {
        const source =
            String(value || '')
                .trim();

        if (!source) {
            return '';
        }

        if (
            source.startsWith('/') ||
            /^https?:\/\//i.test(source) ||
            /^data:image\//i.test(source) ||
            /^blob:/i.test(source)
        ) {
            return source;
        }

        return '';
    }

    function createLobbyMessageAvatar(
        message
    ) {
        const name =
            String(
                message &&
                    message.sender_name ||
                    'Member'
            );

        const source =
            safeLobbyAvatarSource(
                message &&
                    message.profile_picture
            );

        function fallback() {
            const element =
                document.createElement(
                    'div'
                );

            element.className =
                'campfire-challenge-chat-avatar ' +
                'campfire-challenge-chat-avatar--fallback';

            element.textContent =
                name
                    .trim()
                    .charAt(0)
                    .toUpperCase() ||
                'M';

            element.setAttribute(
                'aria-hidden',
                'true'
            );

            return element;
        }

        if (!source) {
            return fallback();
        }

        const image =
            document.createElement(
                'img'
            );

        image.className =
            'campfire-challenge-chat-avatar';

        image.alt = '';
        image.loading = 'lazy';
        image.src = source;

        image.addEventListener(
            'error',
            () => {
                image.replaceWith(
                    fallback()
                );
            },
            {
                once: true
            }
        );

        return image;
    }

    function chatIsOpen() {
        const disclosure = byId('campfireChallengeChatDisclosure');
        return Boolean(disclosure && disclosure.dataset.collapsed !== 'true');
    }

    function updateChatUnreadButton() {
        const count = state.chatUnreadCount;
        document.querySelectorAll(
            '#campfireChallengeChatDisclosureButton, ' +
            '#campfireChallengeImmersiveChat'
        ).forEach(button => {
            let badge = button.querySelector(
                '.campfire-challenge-chat-unread'
            );

            if (!badge) {
                badge = document.createElement('span');
                badge.className = 'campfire-challenge-chat-unread';
                badge.setAttribute('aria-hidden', 'true');
                button.appendChild(badge);
            }

            badge.hidden = count < 1;
            badge.textContent = count > 0 ? ` · ${count}` : '';
            button.setAttribute('aria-label', count > 0
                ? `Chat, ${count} unread message${count === 1 ? '' : 's'}`
                : 'Chat, no unread messages');
        });
    }

    function clearChatUnread() {
        state.chatUnreadMessageIds.clear();
        state.chatUnreadCount = 0;
        updateChatUnreadButton();
    }

    function evaluateChatUnread(
        knownMessageIds,
        unreadMessageIds,
        messages,
        open
    ) {
        const known = new Set(knownMessageIds || []);
        const unread = new Set(unreadMessageIds || []);

        for (const message of messages || []) {
            const id = String(message.id);
            if (message.is_deleted) {
                unread.delete(id);
            } else if (
                !known.has(id) &&
                !message.mine &&
                !open
            ) {
                unread.add(id);
            }
            known.add(id);
        }

        if (open) unread.clear();

        return {
            known,
            unread,
            count: unread.size
        };
    }

    function updateChatUnread(lobby, messages) {
        const challengeId = Number(lobby?.challenge?.id || 0) || null;
        if (challengeId !== state.chatChallengeId) {
            state.chatChallengeId = challengeId;
            state.chatKnownMessageIds = new Set(messages.map(message => String(message.id)));
            clearChatUnread();
            return;
        }
        const next = evaluateChatUnread(
            state.chatKnownMessageIds,
            state.chatUnreadMessageIds,
            messages,
            chatIsOpen()
        );
        state.chatKnownMessageIds = next.known;
        state.chatUnreadMessageIds = next.unread;
        state.chatUnreadCount = next.count;
        updateChatUnreadButton();
    }

    function closeLobbyReactionPickers(
        except = null
    ) {
        document
            .querySelectorAll(
                '.campfire-challenge-reaction-picker'
            )
            .forEach(picker => {
                if (picker !== except) {
                    picker.hidden = true;
                }
            });
    }

    async function reactToLobbyMessage(
        message,
        emoji
    ) {
        if (
            !state.currentLobby ||
            !state.currentLobby.challenge ||
            !message
        ) {
            return;
        }

        try {
            await requestJson(
                `/api/campfire-challenges/${state.currentLobby.challenge.id}/lobby/messages/${message.id}/reactions`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type':
                            'application/json'
                    },
                    body:
                        JSON.stringify({
                            emoji
                        })
                }
            );

            await loadLobby({
                silent: true
            });
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to add reaction.',
                true
            );
        }
    }

    async function editLobbyMessage(
        message
    ) {
        const value =
            root.prompt(
                'Edit your lobby message:',
                message.message
            );

        if (
            value === null
        ) {
            return;
        }

        const text =
            value.trim();

        if (
            !text ||
            text.length > 500
        ) {
            setJoinStatus(
                'Lobby messages must be 1–500 characters.',
                true
            );

            return;
        }

        try {
            await requestJson(
                `/api/campfire-challenges/${state.currentLobby.challenge.id}/lobby/messages/${message.id}`,
                {
                    method: 'PUT',
                    body:
                        JSON.stringify({
                            message:
                                text
                        })
                }
            );

            await loadLobby({
                silent: true
            });
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to edit the message.',
                true
            );
        }
    }

    async function deleteLobbyMessage(
        message
    ) {
        const confirmed =
            root.confirm(
                message.mine
                    ? 'Delete your lobby message?'
                    : 'Remove this lobby message as moderator?'
            );

        if (!confirmed) {
            return;
        }

        try {
            await requestJson(
                `/api/campfire-challenges/${state.currentLobby.challenge.id}/lobby/messages/${message.id}`,
                {
                    method: 'DELETE'
                }
            );

            await loadLobby({
                silent: true
            });
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to delete the message.',
                true
            );
        }
    }


    function renderMessages(
        lobby
    ) {
        const container =
            byId(
                'campfireChallengeChatMessages'
            );

        const form =
            byId(
                'campfireChallengeChatForm'
            );

        if (!container) return;

        container.replaceChildren();

        const messages =
            Array.isArray(
                lobby.messages
            )
                ? lobby.messages
                : [];

        const canReact =
            Boolean(
                lobby.me
            );

        updateChatUnread(lobby, messages);

        if (
            messages.length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'campfire-challenge-empty';

            empty.textContent =
                'No lobby messages yet.';

            container.appendChild(
                empty
            );
        } else {
            messages.forEach(
                message => {
                    const row =
                        document.createElement(
                            'div'
                        );

                    row.className =
                        'campfire-challenge-chat-row';

                    if (message.mine) {
                        row.classList.add(
                            'campfire-challenge-chat-row--mine'
                        );
                    }

                    const avatar =
                        createLobbyMessageAvatar(
                            message
                        );

                    const article =
                        document.createElement(
                            'article'
                        );

                    article.className =
                        'campfire-challenge-chat-message';

                    if (message.mine) {
                        article.classList.add(
                            'campfire-challenge-chat-message--mine'
                        );
                    }

                    const heading =
                        document.createElement(
                            'div'
                        );

                    heading.className =
                        'campfire-challenge-chat-message-heading';

                    const sender =
                        document.createElement(
                            'strong'
                        );

                    sender.textContent =
                        message.sender_name ||
                        'Member';

                    const meta =
                        document.createElement(
                            'small'
                        );

                    meta.textContent =
                        message.updated_at &&
                        !message.is_deleted
                            ? 'edited'
                            : '';

                    heading.append(
                        sender,
                        meta
                    );

                    const body =
                        document.createElement(
                            'p'
                        );

                    if (
                        message.is_deleted
                    ) {
                        body.className =
                            'campfire-challenge-chat-message-deleted';

                        body.textContent =
                            message.deletion_kind ===
                            'moderator'
                                ? 'Message removed by a lobby moderator.'
                                : 'Message deleted.';
                    } else {
                        body.textContent =
                            message.message;
                    }

                    article.append(
                        heading,
                        body
                    );

                    if (
                        !message.is_deleted
                    ) {
                        const reactionArea =
                            document.createElement(
                                'div'
                            );

                        reactionArea.className =
                            'campfire-challenge-reaction-area';

                        const entries =
                            lobbyReactionEntries(
                                message.reactions
                            );

                        if (
                            entries.length > 0
                        ) {
                            const summary =
                                document.createElement(
                                    'div'
                                );

                            summary.className =
                                'campfire-challenge-reaction-summary';

                            entries.forEach(
                                entry => {
                                    const chip =
                                        document.createElement(
                                            canReact
                                                ? 'button'
                                                : 'span'
                                        );

                                    if (canReact) {
                                        chip.type =
                                            'button';
                                    }

                                    chip.className =
                                        'campfire-challenge-reaction-chip';

                                    chip.textContent =
                                        `${entry.emoji} ${entry.count}`;

                                    chip.setAttribute(
                                        'aria-label',
                                        `${entry.count} reaction${entry.count === 1 ? '' : 's'} ${entry.emoji}`
                                    );

                                    if (canReact) {
                                        chip.addEventListener(
                                            'click',
                                            () => {
                                                void reactToLobbyMessage(
                                                    message,
                                                    entry.emoji
                                                );
                                            }
                                        );
                                    }

                                    summary.appendChild(
                                        chip
                                    );
                                }
                            );

                            reactionArea.appendChild(
                                summary
                            );
                        }

                        if (canReact) {
                            const reactionControl =
                                document.createElement(
                                    'div'
                                );

                            reactionControl.className =
                                'campfire-challenge-reaction-control';

                            const reactButton =
                                document.createElement(
                                    'button'
                                );

                            reactButton.type =
                                'button';

                            reactButton.className =
                                'campfire-challenge-react-button';

                            reactButton.textContent =
                                '🤍 React';

                            reactButton.setAttribute(
                                'aria-label',
                                'React to message'
                            );

                            const picker =
                                document.createElement(
                                    'div'
                                );

                            picker.className =
                                'campfire-challenge-reaction-picker';

                            picker.hidden =
                                true;

                            CAMPFIRE_CHALLENGE_CHAT_REACTIONS
                                .forEach(
                                    emoji => {
                                        const choice =
                                            document.createElement(
                                                'button'
                                            );

                                        choice.type =
                                            'button';

                                        choice.className =
                                            'campfire-challenge-reaction-choice';

                                        choice.textContent =
                                            emoji;

                                        choice.setAttribute(
                                            'aria-label',
                                            `React ${emoji}`
                                        );

                                        choice.addEventListener(
                                            'click',
                                            () => {
                                                picker.hidden =
                                                    true;

                                                void reactToLobbyMessage(
                                                    message,
                                                    emoji
                                                );
                                            }
                                        );

                                        picker.appendChild(
                                            choice
                                        );
                                    }
                                );

                            reactButton.addEventListener(
                                'click',
                                () => {
                                    const opening =
                                        picker.hidden;

                                    closeLobbyReactionPickers(
                                        picker
                                    );

                                    picker.hidden =
                                        !opening;
                                }
                            );

                            reactionControl.append(
                                reactButton,
                                picker
                            );

                            reactionArea.appendChild(
                                reactionControl
                            );
                        }

                        article.appendChild(
                            reactionArea
                        );
                    }

                    if (
                        !message.is_deleted &&
                        (
                            message.mine ||
                            lobby.can_manage
                        )
                    ) {
                        const actions =
                            document.createElement(
                                'div'
                            );

                        actions.className =
                            'campfire-challenge-chat-message-actions';

                        if (
                            message.mine
                        ) {
                            const edit =
                                document.createElement(
                                    'button'
                                );

                            edit.type =
                                'button';

                            edit.className =
                                'btn btn-outline btn-xs';

                            edit.textContent =
                                'Edit';

                            edit.addEventListener(
                                'click',
                                () =>
                                    editLobbyMessage(
                                        message
                                    )
                            );

                            actions.appendChild(
                                edit
                            );
                        }

                        const remove =
                            document.createElement(
                                'button'
                            );

                        remove.type =
                            'button';

                        remove.className =
                            'btn btn-outline btn-xs';

                        remove.textContent =
                            message.mine
                                ? 'Delete'
                                : 'Moderate';

                        remove.addEventListener(
                            'click',
                            () =>
                                deleteLobbyMessage(
                                    message
                                )
                        );

                        actions.appendChild(
                            remove
                        );

                        article.appendChild(
                            actions
                        );
                    }

                    row.append(
                        avatar,
                        article
                    );

                    container.appendChild(
                        row
                    );
                }
            );
        }

        if (form) {
            form.hidden =
                !(
                    lobby.can_manage ||
                    lobby.me
                );
        }

        container.scrollTop =
            container.scrollHeight;
    }

    function renderLobby(lobby) {
        const empty =
            byId(
                'campfireChallengeLobbyEmpty'
            );

        const active =
            byId(
                'campfireChallengeLobbyActive'
            );

        const status =
            byId(
                'campfireChallengeLobbyStatus'
            );

        if (
            !empty ||
            !active
        ) {
            return;
        }

        state.currentLobby =
            lobby || null;

        if (
            root.V10Expansion &&
            typeof root.V10Expansion
                .updateCampfireChallengeSummary ===
                'function'
        ) {
            root.V10Expansion
                .updateCampfireChallengeSummary({
                    lobby: lobby || null
                });
        }

        if (!lobby) {
            state.chatChallengeId = null;
            state.chatKnownMessageIds.clear();
            clearChatUnread();
            empty.hidden =
                false;

            active.hidden =
                true;

            if (status) {
                status.textContent =
                    'No live Challenge is open right now';
            }

            const emptyText =
                byId(
                    'campfireChallengeLobbyEmptyText'
                );

            if (emptyText) {
                emptyText.textContent =
                    'When a host opens the lobby, it will appear here automatically.';
            }

            return;
        }

        empty.hidden =
            true;

        active.hidden =
            false;

        const title =
            byId(
                'campfireChallengeLiveTitle'
            );

        const summary =
            byId(
                'campfireChallengeLiveSummary'
            );

        if (title) {
            title.textContent =
                lobby.challenge?.title ||
                'Campfire Challenge';
        }

        const teams =
            Array.isArray(
                lobby.teams
            )
                ? lobby.teams
                : [];

        const participants =
            Array.isArray(
                lobby.participants
            )
                ? lobby.participants
                : [];

        const ready =
            participants.filter(
                person =>
                    person.ready
            ).length;

        if (summary) {
            summary.textContent =
                `${teams.length} participating Campfires · ${participants.length} joined · ${ready} ready`;
        }

        renderJoinControls(
            lobby
        );

        renderRoster(
            lobby
        );

        renderMessages(
            lobby
        );
    }

    async function loadLobby({
        silent = false
    } = {}) {
        if (
            state.lobbyLoading
        ) {
            return;
        }

        state.lobbyLoading =
            true;

        try {
            const data =
                await requestJson(
                    '/api/campfire-challenges/lobby/current'
                );

            renderLobby(
                data.lobby || null
            );
        } catch (error) {
            if (
                error.code ===
                'MEMBER_ACCOUNT_REQUIRED'
            ) {
                renderLobby(null);

                const status =
                    byId(
                        'campfireChallengeLobbyStatus'
                    );

                const detail =
                    byId(
                        'campfireChallengeLobbyEmptyText'
                    );

                if (status) {
                    status.textContent =
                        'A linked member profile is required';
                }

                if (detail) {
                    detail.textContent =
                        'Claim or link your member account before joining a Campfire Challenge.';
                }

                return;
            }

            if (!silent) {
                const status =
                    byId(
                        'campfireChallengeLobbyStatus'
                    );

                if (status) {
                    status.textContent =
                        'Unable to load the live lobby';
                }

                setJoinStatus(
                    error.message ||
                        'Unable to load the live lobby.',
                    true
                );
            }
        } finally {
            state.lobbyLoading =
                false;

            if (state.chatRefreshPending) {
                state.chatRefreshPending = false;
                void loadLobby({
                    silent: true
                });
            }
        }
    }

    async function joinLobby() {
        const lobby =
            state.currentLobby;

        const select =
            byId(
                'campfireChallengeJoinCampfire'
            );

        if (
            !lobby ||
            !select
        ) {
            return;
        }

        const campfireId =
            Number(
                select.value
            );

        if (
            !Number.isSafeInteger(
                campfireId
            ) ||
            campfireId < 1
        ) {
            setJoinStatus(
                'Select a participating Campfire.',
                true
            );

            return;
        }

        setJoinStatus(
            'Joining lobby…'
        );

        try {
            const data =
                await requestJson(
                    `/api/campfire-challenges/${lobby.challenge.id}/lobby/join`,
                    {
                        method: 'POST',
                        body:
                            JSON.stringify({
                                campfire_id:
                                    campfireId
                            })
                    }
                );

            renderLobby(
                data.lobby
            );
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to join the lobby.',
                true
            );
        }
    }

    async function leaveLobby() {
        const lobby =
            state.currentLobby;

        if (!lobby) return;

        setJoinStatus(
            'Leaving lobby…'
        );

        try {
            const data =
                await requestJson(
                    `/api/campfire-challenges/${lobby.challenge.id}/lobby/leave`,
                    {
                        method: 'POST'
                    }
                );

            renderLobby(
                data.lobby
            );
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to leave the lobby.',
                true
            );
        }
    }

    async function toggleReady() {
        const lobby =
            state.currentLobby;

        if (
            !lobby ||
            !lobby.me
        ) {
            return;
        }

        const ready =
            !Boolean(
                lobby.me.ready
            );

        setJoinStatus(
            ready
                ? 'Marking you Ready…'
                : 'Updating Ready state…'
        );

        try {
            const data =
                await requestJson(
                    `/api/campfire-challenges/${lobby.challenge.id}/lobby/ready`,
                    {
                        method: 'POST',
                        body:
                            JSON.stringify({
                                ready
                            })
                    }
                );

            renderLobby(
                data.lobby
            );
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to update Ready state.',
                true
            );
        }
    }

    async function sendHeartbeat() {
        const lobby =
            state.currentLobby;

        if (
            !challengePanelVisible() ||
            !lobby ||
            !lobby.me
        ) {
            return;
        }

        try {
            await requestJson(
                `/api/campfire-challenges/${lobby.challenge.id}/lobby/heartbeat`,
                {
                    method: 'POST'
                }
            );
        } catch (error) {
            if (
                error.code ===
                'LOBBY_NOT_OPEN'
            ) {
                await loadLobby({
                    silent: true
                });
            }
        }
    }

    async function submitChat(
        event
    ) {
        event.preventDefault();

        const lobby =
            state.currentLobby;

        const input =
            byId(
                'campfireChallengeChatInput'
            );

        if (
            !lobby ||
            !input
        ) {
            return;
        }

        const message =
            input.value.trim();

        if (
            !message ||
            message.length > 500
        ) {
            setJoinStatus(
                'Lobby messages must be 1–500 characters.',
                true
            );

            return;
        }

        const send =
            byId(
                'campfireChallengeChatSend'
            );

        if (send) {
            send.disabled =
                true;
        }

        try {
            await requestJson(
                `/api/campfire-challenges/${lobby.challenge.id}/lobby/messages`,
                {
                    method: 'POST',
                    body:
                        JSON.stringify({
                            message
                        })
                }
            );

            input.value = '';

            await loadLobby({
                silent: true
            });
        } catch (error) {
            setJoinStatus(
                error.message ||
                    'Unable to send the lobby message.',
                true
            );
        } finally {
            if (send) {
                send.disabled =
                    false;
            }
        }
    }

    async function loadAdmin(
        force = false
    ) {
        if (!canManage()) return;

        if (
            state.loading ||
            (
                state.loaded &&
                !force
            )
        ) {
            return;
        }

        state.loading =
            true;

        try {
            await Promise.all([
                loadEligibleCampfires(),
                loadChallenges()
            ]);

            state.loaded =
                true;
        } catch (error) {
            setStatus(
                error.message ||
                    'Unable to load Campfire Challenge setup.',
                true
            );

            const list =
                byId(
                    'campfireChallengeList'
                );

            if (list) {
                list.textContent =
                    'Unable to load Challenges.';
            }
        } finally {
            state.loading =
                false;
        }
    }

    function startPolling() {
        if (
            !state.lobbyPollTimer
        ) {
            state.lobbyPollTimer =
                root.setInterval(
                    () => {
                        if (
                            challengePanelVisible()
                        ) {
                            loadLobby({
                                silent: true
                            });
                        }
                    },
                    POLL_INTERVAL_MS
                );
        }

        if (
            !state.heartbeatTimer
        ) {
            state.heartbeatTimer =
                root.setInterval(
                    () => {
                        if (
                            challengePanelVisible()
                        ) {
                            sendHeartbeat();
                        }
                    },
                    HEARTBEAT_INTERVAL_MS
                );
        }
    }

    async function load(
        force = false
    ) {
        refreshAccess();

        startPolling();

        await loadLobby({
            silent: false
        });

        if (canManage()) {
            await loadAdmin(
                force
            );
        }
    }

    function refreshAccess() {
        const button =
            byId(
                'gamesSegmentChallenges'
            );

        if (button) {
            button.hidden =
                false;
        }

        const adminSetup =
            byId(
                'campfireChallengeAdminSetup'
            );

        if (adminSetup) {
            adminSetup.hidden =
                !canManage();
        }

        const submit =
            byId(
                'campfireChallengeSubmit'
            );

        if (submit) {
            const editing =
                Boolean(
                    byId(
                        'campfireChallengeId'
                    )?.value
                );

            if (
                editing &&
                !canEdit()
            ) {
                submit.title =
                    'Challenge editing requires edit-entry permission.';
            } else if (
                !editing &&
                !canCreate()
            ) {
                submit.title =
                    'Challenge creation requires add-entry permission.';
            } else {
                submit.removeAttribute(
                    'title'
                );
            }
        }
    }

    function init() {
        refreshAccess();

        byId(
            'campfireChallengeForm'
        )?.addEventListener(
            'submit',
            submitChallenge
        );

        byId(
            'campfireChallengeTitle'
        )?.addEventListener(
            'input',
            refreshSelectionState
        );

        byId(
            'campfireChallengeCancelEdit'
        )?.addEventListener(
            'click',
            resetForm
        );

        byId(
            'campfireChallengeRefresh'
        )?.addEventListener(
            'click',
            () =>
                loadAdmin(true)
        );

        byId(
            'campfireChallengeLobbyRefresh'
        )?.addEventListener(
            'click',
            () =>
                loadLobby({
                    silent: false
                })
        );

        byId(
            'campfireChallengeJoin'
        )?.addEventListener(
            'click',
            joinLobby
        );

        byId(
            'campfireChallengeLeave'
        )?.addEventListener(
            'click',
            leaveLobby
        );

        byId(
            'campfireChallengeReady'
        )?.addEventListener(
            'click',
            toggleReady
        );

        byId(
            'campfireChallengeChatForm'
        )?.addEventListener(
            'submit',
            submitChat
        );

        root.addEventListener(
            'campfire-challenge:lobby-message-changed',
            event => {
                const challengeId =
                    Number(
                        event.detail &&
                        event.detail.challenge_id
                    );

                if (
                    !challengeId ||
                    challengeId !==
                        Number(state.currentLobby?.challenge?.id)
                ) {
                    return;
                }

                if (state.lobbyLoading) {
                    state.chatRefreshPending = true;
                    return;
                }

                void loadLobby({
                    silent: true
                });
            }
        );

        root.setTimeout(
            refreshAccess,
            1200
        );
    }

    root.CampfireChallengeUI =
        Object.freeze({
            init,
            load,
            refreshAccess,
            loadLobby,
            markChatRead: clearChatUnread,
            renderChatUnread: updateChatUnreadButton,
            evaluateChatUnread
        });

    document.addEventListener(
        'DOMContentLoaded',
        init
    );
})(window);
