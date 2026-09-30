(function (root) {
    'use strict';

    const document =
        root.document;

    if (!document) {
        return;
    }

    const state = {
        initialized: false,
        active: false,
        dismissed: false,
        rosterOpen: false,
        chatOpen: false,
        hostToolsOpen: false,
        gameplayActive: false,
        toolbar: null,
        reopen: null,
        rosterSection: null,
        chatSection: null,
        observer: null,
        syncFrame: null
    };

    function byId(id) {
        return document.getElementById(id);
    }

    function setText(
        node,
        value
    ) {
        if (
            node &&
            node.textContent !== value
        ) {
            node.textContent =
                value;
        }
    }

    function localManagerPermission() {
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

    function lobbyActive() {
        const node =
            byId(
                'campfireChallengeLobbyActive'
            );

        return Boolean(
            node &&
            !node.hidden
        );
    }

    function memberJoined() {
        const node =
            byId(
                'campfireChallengeMemberControls'
            );

        return Boolean(
            node &&
            !node.hidden
        );
    }

    function hostAvailable() {
        const host =
            byId(
                'campfireChallengeHostConsole'
            );

        return Boolean(
            host &&
            !host.hidden &&
            localManagerPermission()
        );
    }

    function eligibleForImmersive() {
        return Boolean(
            lobbyActive() &&
            (
                memberJoined() ||
                hostAvailable()
            )
        );
    }

    function challengeExperienceVisible() {
        const panel =
            byId(
                'gamesChallengePanel'
            );

        const experience =
            byId(
                'campfireChallengeExperience'
            );

        return Boolean(
            panel &&
            !panel.hidden &&
            experience &&
            !experience.hidden
        );
    }

    function makeButton({
        id,
        label,
        className = '',
        expanded = null
    }) {
        const button =
            document.createElement(
                'button'
            );

        button.type =
            'button';

        button.id =
            id;

        button.className =
            (
                'campfire-challenge-immersive-action ' +
                className
            ).trim();

        button.textContent =
            label;

        if (
            expanded !== null
        ) {
            button.setAttribute(
                'aria-expanded',
                expanded
                    ? 'true'
                    : 'false'
            );
        }

        return button;
    }

    function locateSecondaryPanels() {
        const roster =
            byId(
                'campfireChallengeRoster'
            );

        const chat =
            byId(
                'campfireChallengeChatMessages'
            );

        state.rosterSection =
            roster
                ? roster.closest(
                    'section'
                )
                : null;

        state.chatSection =
            chat
                ? chat.closest(
                    'section'
                )
                : null;

        if (state.rosterSection) {
            state.rosterSection.dataset
                .campfireImmersivePanel =
                'participants';
        }

        if (state.chatSection) {
            state.chatSection.dataset
                .campfireImmersivePanel =
                'chat';
        }
    }

    function setRosterOpen(
        open
    ) {
        state.rosterOpen =
            Boolean(open);

        if (
            state.rosterSection
        ) {
            state.rosterSection.dataset
                .collapsed =
                state.rosterOpen
                    ? 'false'
                    : 'true';
        }

        const button =
            byId(
                'campfireChallengeImmersiveParticipants'
            );

        if (button) {
            button.setAttribute(
                'aria-expanded',
                state.rosterOpen
                    ? 'true'
                    : 'false'
            );
        }
    }

    function setChatOpen(
        open
    ) {
        state.chatOpen =
            Boolean(open);

        if (state.chatOpen) {
            root.CampfireChallengeUI
                ?.markChatRead?.();
        }

        if (
            state.chatSection
        ) {
            state.chatSection.dataset
                .collapsed =
                state.chatOpen
                    ? 'false'
                    : 'true';
        }

        const button =
            byId(
                'campfireChallengeImmersiveChat'
            );

        if (button) {
            button.setAttribute(
                'aria-expanded',
                state.chatOpen
                    ? 'true'
                    : 'false'
            );
        }
    }

    function setHostToolsOpen(
        open
    ) {
        const allowed =
            hostAvailable();

        state.hostToolsOpen =
            Boolean(
                open &&
                allowed
            );

        document.body.classList.toggle(
            'campfire-challenge-host-tools-open',
            state.hostToolsOpen
        );

        const button =
            byId(
                'campfireChallengeImmersiveHostToggle'
            );

        if (button) {
            button.hidden =
                !allowed;

            button.setAttribute(
                'aria-expanded',
                state.hostToolsOpen
                    ? 'true'
                    : 'false'
            );
        }
    }

    function updateFullscreenButton() {
        const button =
            byId(
                'campfireChallengeImmersiveFullscreen'
            );

        const shell =
            byId(
                'campfireChallengeLobby'
            );

        if (
            !button ||
            !shell
        ) {
            return;
        }

        const fullscreen =
            document.fullscreenElement ===
            shell;

        setText(
            button,
            fullscreen
                ? '⛶ Exit Full Screen'
                : '⛶ Full Screen'
        );

        button.setAttribute(
            'aria-pressed',
            fullscreen
                ? 'true'
                : 'false'
        );

        button.disabled =
            !(
                typeof shell.requestFullscreen ===
                    'function' ||
                fullscreen
            );
    }

    async function toggleFullscreen() {
        const shell =
            byId(
                'campfireChallengeLobby'
            );

        if (!shell) {
            return;
        }

        try {
            if (
                document.fullscreenElement ===
                shell
            ) {
                if (
                    typeof document.exitFullscreen ===
                    'function'
                ) {
                    await document
                        .exitFullscreen();
                }
            } else if (
                typeof shell.requestFullscreen ===
                    'function'
            ) {
                await shell
                    .requestFullscreen();
            }
        } catch (error) {
            console.warn(
                '[Campfire Challenge] Full Screen request failed.',
                error
            );
        }

        updateFullscreenButton();
    }

    function createToolbar() {
        if (
            state.toolbar &&
            state.toolbar.isConnected
        ) {
            return;
        }

        const shell =
            byId(
                'campfireChallengeLobby'
            );

        if (!shell) {
            return;
        }

        const toolbar =
            document.createElement(
                'div'
            );

        toolbar.id =
            'campfireChallengeImmersiveToolbar';

        toolbar.className =
            'campfire-challenge-immersive-toolbar';

        toolbar.hidden =
            true;

        toolbar.setAttribute(
            'role',
            'toolbar'
        );

        toolbar.setAttribute(
            'aria-label',
            'Live Challenge view controls'
        );

        const identity =
            document.createElement(
                'div'
            );

        identity.className =
            'campfire-challenge-immersive-toolbar__identity';

        const flame =
            document.createElement(
                'div'
            );

        flame.className =
            'campfire-challenge-immersive-toolbar__flame';

        flame.setAttribute(
            'aria-hidden',
            'true'
        );

        flame.textContent =
            '🔥';

        const copy =
            document.createElement(
                'div'
            );

        copy.className =
            'campfire-challenge-immersive-toolbar__copy';

        const title =
            document.createElement(
                'div'
            );

        title.id =
            'campfireChallengeImmersiveTitle';

        title.className =
            'campfire-challenge-immersive-toolbar__title';

        title.textContent =
            'Live Challenge';

        const meta =
            document.createElement(
                'div'
            );

        meta.id =
            'campfireChallengeImmersiveMeta';

        meta.className =
            'campfire-challenge-immersive-toolbar__meta';

        meta.textContent =
            'Waiting for Campfires';

        copy.append(
            title,
            meta
        );

        identity.append(
            flame,
            copy
        );

        const actions =
            document.createElement(
                'div'
            );

        actions.className =
            'campfire-challenge-immersive-toolbar__actions';

        const participants =
            makeButton({
                id:
                    'campfireChallengeImmersiveParticipants',
                label:
                    '👥 Participants',
                expanded:
                    false
            });

        participants.addEventListener(
            'click',
            () =>
                setRosterOpen(
                    !state.rosterOpen
                )
        );

        const chat =
            makeButton({
                id:
                    'campfireChallengeImmersiveChat',
                label:
                    '💬 Chat',
                expanded:
                    false
            });

        chat.addEventListener(
            'click',
            () =>
                setChatOpen(
                    !state.chatOpen
                )
        );

        const host =
            makeButton({
                id:
                    'campfireChallengeImmersiveHostToggle',
                label:
                    '⚙ Host',
                expanded:
                    false
            });

        host.hidden =
            true;

        host.addEventListener(
            'click',
            () =>
                setHostToolsOpen(
                    !state.hostToolsOpen
                )
        );

        const fullscreen =
            makeButton({
                id:
                    'campfireChallengeImmersiveFullscreen',
                label:
                    '⛶ Full Screen'
            });

        fullscreen.setAttribute(
            'aria-pressed',
            'false'
        );

        fullscreen.addEventListener(
            'click',
            () =>
                toggleFullscreen()
        );

        const close =
            makeButton({
                id:
                    'campfireChallengeImmersiveClose',
                label:
                    '✕ Close',
                className:
                    'campfire-challenge-immersive-action--close'
            });

        close.setAttribute(
            'aria-label',
            'Close game view without leaving the Challenge'
        );

        /*
         * Presentation-only exit:
         * does NOT click Leave Lobby,
         * does NOT call Abort & Reset,
         * does NOT make a network request.
         */
        close.addEventListener(
            'click',
            () =>
                exitImmersive({
                    dismiss:
                        true
                })
        );

        actions.append(
            participants,
            chat,
            host,
            fullscreen,
            close
        );

        toolbar.append(
            identity,
            actions
        );

        shell.prepend(
            toolbar
        );

        state.toolbar =
            toolbar;

        root.CampfireChallengeUI
            ?.renderChatUnread?.();
    }

    /*
     * CAMPFIRE_CHALLENGE_IMMERSIVE_UX_POLISH_V2
     *
     * UI/presentation helpers only.
     * These functions never change authoritative Challenge state.
     */

    function ensurePanelMinimizeControl(
        section,
        type
    ) {
        if (!section) {
            return;
        }

        const id =
            type === 'participants'
                ? 'campfireChallengeParticipantsMinimize'
                : 'campfireChallengeChatMinimize';

        if (byId(id)) {
            return;
        }

        const button =
            document.createElement(
                'button'
            );

        button.type =
            'button';

        button.id =
            id;

        button.className =
            'campfire-challenge-panel-minimize';

        button.textContent =
            '— Minimize';

        button.setAttribute(
            'aria-label',
            type === 'participants'
                ? 'Minimize participants'
                : 'Minimize lobby chat'
        );

        button.addEventListener(
            'click',
            () => {
                if (
                    type ===
                    'participants'
                ) {
                    setRosterOpen(
                        false
                    );
                } else {
                    setChatOpen(
                        false
                    );
                }
            }
        );

        section.prepend(
            button
        );
    }

    function ensurePanelMinimizeControls() {
        ensurePanelMinimizeControl(
            state.rosterSection,
            'participants'
        );

        ensurePanelMinimizeControl(
            state.chatSection,
            'chat'
        );
    }

    function detectGameplayActive() {
        // CAMPFIRE_CHALLENGE_QUESTION_PRIORITY_V3
        const status =
            byId(
                'campfireChallengeRoundStatus'
            );

        const statusText =
            status
                ? (
                    (
                        status.dataset &&
                        status.dataset.status
                            ? status.dataset.status
                            : ''
                    ) +
                    ' ' +
                    (
                        status.textContent ||
                        ''
                    )
                )
                    .trim()
                    .toLowerCase()
                : '';

        if (
            /\b(running|live|paused|complete|completed)\b/
                .test(
                    statusText
                )
        ) {
            return true;
        }

        const controller =
            byId(
                'campfireChallengeControllerState'
            );

        const controllerText =
            controller
                ? (
                    controller.textContent ||
                    ''
                )
                    .trim()
                    .toLowerCase()
                : '';

        return (
            controllerText.includes(
                'answers open'
            ) ||
            /\blive\b/
                .test(
                    controllerText
                ) ||
            /\bflame\s+\d+\b/
                .test(
                    controllerText
                ) ||
            /\bquestion\s+\d+\b/
                .test(
                    controllerText
                )
        );
    }

    function setGameplayActive(
        active
    ) {
        const next =
            Boolean(active);

        const changed =
            next !==
            state.gameplayActive;

        state.gameplayActive =
            next;

        document.documentElement
            .classList.toggle(
                'campfire-challenge-gameplay-active',
                next
            );

        document.body.classList.toggle(
            'campfire-challenge-gameplay-active',
            next
        );

        if (
            changed &&
            next
        ) {
            /*
             * Game/question content now receives priority.
             */
            setRosterOpen(
                false
            );

            setChatOpen(
                false
            );

            setHostToolsOpen(
                false
            );

            const engine =
                byId(
                    'campfireChallengeLiveEngine'
                );

            if (engine) {
                engine.scrollTop =
                    0;
            }
        }
    }

    function createReopenControl() {
        if (
            state.reopen &&
            state.reopen.isConnected
        ) {
            return;
        }

        const button =
            document.createElement(
                'button'
            );

        button.type =
            'button';

        button.id =
            'campfireChallengeImmersiveReopen';

        button.className =
            'campfire-challenge-immersive-reopen';

        button.innerHTML =
            '<span aria-hidden="true">🔥</span>' +
            '<span>Open Game View</span>';

        button.hidden =
            true;

        button.setAttribute(
            'aria-label',
            'Open immersive Live Challenge game view'
        );

        button.addEventListener(
            'click',
            () => {
                state.dismissed =
                    false;

                enterImmersive({
                    explicit:
                        true
                });
            }
        );

        /*
         * Body-level placement keeps this important CTA visible
         * even when the inline Live Challenge card is scrolled.
         */
        document.body.appendChild(
            button
        );

        state.reopen =
            button;
    }

    function updateToolbarCopy() {
        const titleNode =
            byId(
                'campfireChallengeImmersiveTitle'
            );

        const metaNode =
            byId(
                'campfireChallengeImmersiveMeta'
            );

        const liveTitle =
            byId(
                'campfireChallengeLiveTitle'
            );

        const liveSummary =
            byId(
                'campfireChallengeLiveSummary'
            );

        const realtime =
            byId(
                'campfireChallengeRealtimeStatus'
            );

        const online =
            byId(
                'campfireChallengeOnlineCount'
            );

        const participantsButton =
            byId(
                'campfireChallengeImmersiveParticipants'
            );

        const title =
            (
                liveTitle &&
                liveTitle.textContent
            )
                ? liveTitle
                    .textContent
                    .trim()
                : 'Campfire Challenge';

        const summary =
            (
                liveSummary &&
                liveSummary.textContent
            )
                ? liveSummary
                    .textContent
                    .trim()
                : '';

        const connection =
            (
                realtime &&
                realtime.textContent
            )
                ? realtime
                    .textContent
                    .trim()
                : '';

        setText(
            titleNode,
            `🔥 ${title}`
        );

        setText(
            metaNode,
            [
                summary,
                connection
            ]
                .filter(Boolean)
                .join(' · ')
                ||
                'Live Challenge'
        );

        if (participantsButton) {
            const count =
                (
                    online &&
                    online.textContent
                )
                    ? online
                        .textContent
                        .trim()
                    : '';

            setText(
                participantsButton,
                count
                    ? `👥 ${count}`
                    : '👥 Participants'
            );
        }
    }

    function updateReopenVisibility() {
        if (!state.reopen) {
            return;
        }

        state.reopen.hidden =
            !(
                lobbyActive() &&
                challengeExperienceVisible() &&
                eligibleForImmersive() &&
                !state.active
            );
    }

    function enterImmersive({
        explicit = false
    } = {}) {
        if (
            !eligibleForImmersive()
        ) {
            return;
        }

        createToolbar();
        createReopenControl();
        locateSecondaryPanels();
        ensurePanelMinimizeControls();

        const shell =
            byId(
                'campfireChallengeLobby'
            );

        if (!shell) {
            return;
        }

        if (explicit) {
            state.dismissed =
                false;
        }

        state.active =
            true;

        shell.classList.add(
            'campfire-challenge-immersive-shell'
        );

        document.documentElement
            .classList.add(
                'campfire-challenge-immersive-active'
            );

        document.body.classList.add(
            'campfire-challenge-immersive-active'
        );

        if (state.toolbar) {
            state.toolbar.hidden =
                false;
        }

        setRosterOpen(
            false
        );

        setChatOpen(
            false
        );

        setHostToolsOpen(
            false
        );

        updateToolbarCopy();
        updateFullscreenButton();
        updateReopenVisibility();
    }

    function exitImmersive({
        dismiss = true
    } = {}) {
        const shell =
            byId(
                'campfireChallengeLobby'
            );

        if (
            document.fullscreenElement ===
                shell &&
            typeof document.exitFullscreen ===
                'function'
        ) {
            document
                .exitFullscreen()
                .catch(
                    () => {}
                );
        }

        if (shell) {
            shell.classList.remove(
                'campfire-challenge-immersive-shell'
            );
        }

        document.documentElement
            .classList.remove(
                'campfire-challenge-immersive-active'
            );

        document.body.classList.remove(
            'campfire-challenge-immersive-active',
            'campfire-challenge-host-tools-open',
            'campfire-challenge-gameplay-active'
        );

        document.documentElement
            .classList.remove(
                'campfire-challenge-gameplay-active'
            );

        state.gameplayActive =
            false;

        if (state.toolbar) {
            state.toolbar.hidden =
                true;
        }

        state.active =
            false;

        state.hostToolsOpen =
            false;

        state.dismissed =
            Boolean(dismiss);

        updateReopenVisibility();
    }

    function sync() {
        createToolbar();
        createReopenControl();
        locateSecondaryPanels();
        ensurePanelMinimizeControls();

        /*
         * Once there is no active lobby, a previous manual dismissal
         * must not suppress the next Challenge.
         */
        if (!lobbyActive()) {
            state.dismissed =
                false;

            if (state.active) {
                exitImmersive({
                    dismiss:
                        false
                });
            }

            updateReopenVisibility();
            return;
        }

                const eligible =
            eligibleForImmersive();

        /*
         * REAL-DEVICE ROUTE GUARD V5
         *
         * A live Challenge may continue to exist while the user is
         * simply browsing the Games list.
         *
         * Immersive mode is allowed ONLY while the actual selected
         * Challenge experience is visible. Otherwise its html/body
         * full-viewport state can leave the ordinary Games page
         * scroll-locked.
         */
        const experienceVisible =
            challengeExperienceVisible();

        if (
            state.active &&
            (
                !eligible ||
                !experienceVisible
            )
        ) {
            exitImmersive({
                dismiss:
                    false
            });

            updateReopenVisibility();

            return;
        }

        if (
            experienceVisible &&
            eligible &&
            !state.active &&
            !state.dismissed
        ) {
            enterImmersive();
        }

        if (
            state.active
        ) {
            setGameplayActive(
                detectGameplayActive()
            );

            updateToolbarCopy();

            if (
                !hostAvailable() &&
                state.hostToolsOpen
            ) {
                setHostToolsOpen(
                    false
                );
            } else {
                setHostToolsOpen(
                    state.hostToolsOpen
                );
            }

            updateFullscreenButton();
        }

        updateReopenVisibility();
    }

    function scheduleSync() {
        if (
            state.syncFrame
        ) {
            return;
        }

        state.syncFrame =
            root.requestAnimationFrame(
                () => {
                    state.syncFrame =
                        null;

                    sync();
                }
            );
    }

    function wireExistingControls() {
        const join =
            byId(
                'campfireChallengeJoin'
            );

        const leave =
            byId(
                'campfireChallengeLeave'
            );

        if (join) {
            join.addEventListener(
                'click',
                () => {
                    /*
                     * Successful joining is rendered asynchronously
                     * by the existing lobby module.
                     */
                    state.dismissed =
                        false;

                    root.setTimeout(
                        scheduleSync,
                        100
                    );

                    root.setTimeout(
                        scheduleSync,
                        350
                    );
                },
                true
            );
        }

        if (leave) {
            leave.addEventListener(
                'click',
                () => {
                    root.setTimeout(
                        scheduleSync,
                        100
                    );
                },
                true
            );
        }
    }

    function init() {
        if (
            state.initialized
        ) {
            return;
        }

        const lobby =
            byId(
                'campfireChallengeLobby'
            );

        if (!lobby) {
            return;
        }

        state.initialized =
            true;

        createToolbar();
        createReopenControl();
        locateSecondaryPanels();
        wireExistingControls();

        state.observer =
            new MutationObserver(
                scheduleSync
            );

        state.observer.observe(
            lobby,
            {
                subtree:
                    true,
                childList:
                    true,
                characterData:
                    true,
                attributes:
                    true,
                attributeFilter: [
                    'hidden',
                    'class',
                    'aria-hidden'
                ]
            }
        );

        document.addEventListener(
            'fullscreenchange',
            updateFullscreenButton
        );

        /*
         * Escape closes the immersive view only when the browser
         * itself is not consuming Escape to leave Full Screen.
         */
        document.addEventListener(
            'keydown',
            event => {
                if (
                    !state.active ||
                    event.key !==
                        'Escape' ||
                    document.fullscreenElement
                ) {
                    return;
                }

                const target =
                    event.target;

                if (
                    target &&
                    (
                        target.matches(
                            'input, textarea, select'
                        ) ||
                        target.isContentEditable
                    )
                ) {
                    return;
                }

                event.preventDefault();

                exitImmersive({
                    dismiss:
                        true
                });
            },
            true
        );

        scheduleSync();
    }

    root.CampfireChallengeImmersive = {
        enter:
            () =>
                enterImmersive({
                    explicit:
                        true
                }),

        exit:
            () =>
                exitImmersive({
                    dismiss:
                        true
                }),

        sync,

        isActive:
            () =>
                state.active
    };

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            init,
            {
                once:
                    true
            }
        );
    } else {
        init();
    }
})(window);
