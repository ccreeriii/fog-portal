'use strict';

/*
 * Fire Of God Ministries Community Portal
 * Communications + Inbox UX refinement
 *
 * Presentation-only layer.
 * No messaging API, permission, database, delivery,
 * conversation-history, or backend behavior is changed.
 */

(function communicationsInboxUx(root) {
    const UPDATES_ID = "inboxContainer";
    const PRIVATE_CANDIDATE_IDS = ["directInboxConversationStyles", "directInboxConversationPanel", "directInboxConversationList"];

    const communicationsState = {
        mode: 'receive',
        receive: 'direct',
        send: 'broadcast'
    };

    const inboxState = {
        view: 'updates'
    };

    let scheduled = false;

    function byId(id) {
        return document.getElementById(id);
    }

    function normalizedText(element) {
        return element && typeof element.textContent === 'string'
            ? element.textContent.replace(/\s+/g, ' ').trim()
            : '';
    }

    function installStyles() {
        if (byId('communicationsInboxUxStyles')) {
            return;
        }

        const style = document.createElement('style');
        style.id = 'communicationsInboxUxStyles';

        style.textContent = `
            .portal-ux-segmented {
                display:grid;
                grid-template-columns:repeat(2,minmax(0,1fr));
                gap:8px;
                width:100%;
            }

            .portal-ux-segmented + .portal-ux-segmented {
                margin-top:10px;
            }

            .portal-ux-segmented button {
                appearance:none;
                width:100%;
                min-width:0;
                border:1px solid var(--border-color,#dbe2ea);
                border-radius:10px;
                background:#fff;
                color:var(--text-main,#334155);
                padding:11px 10px;
                font:inherit;
                font-weight:750;
                line-height:1.2;
                cursor:pointer;
                transition:
                    background .15s ease,
                    border-color .15s ease,
                    color .15s ease,
                    box-shadow .15s ease;
            }

            .portal-ux-segmented button:hover {
                background:#f8fafc;
            }

            .portal-ux-segmented button.active,
            .portal-ux-segmented button[aria-selected="true"] {
                border-color:var(--primary,#FF6B00);
                background:#FFF3E8;
                color:var(--primary-hover,#E05D00);
                box-shadow:0 0 0 1px rgba(255,107,0,.08);
            }

            .portal-ux-primary-tabs button.active,
            .portal-ux-primary-tabs button[aria-selected="true"] {
                background:var(--primary,#FF6B00);
                border-color:var(--primary,#FF6B00);
                color:#fff;
            }

            .portal-ux-controls {
                margin-bottom:14px;
            }

            .portal-ux-subtabs {
                margin-top:10px;
            }

            .portal-ux-hidden {
                display:none !important;
            }

            #directInboxConversationPanel > .direct-inbox-actions {
                display:grid !important;
                grid-template-columns:repeat(2,minmax(0,1fr)) !important;
                gap:10px !important;
                width:100% !important;
                margin:0 0 10px !important;
                flex-wrap:nowrap !important;
            }

            #directInboxConversationPanel > .direct-inbox-actions > .direct-inbox-action {
                display:flex !important;
                align-items:center;
                justify-content:center;
                width:100% !important;
                min-width:0 !important;
                margin:0 !important;
                white-space:normal;
                text-align:center;
            }

            #directInboxConversationPanel {
                margin-bottom:0;
            }

            #directInboxPrivateContent {
                width:100%;
            }

            #inboxConversationActionRow {
                display:grid !important;
                grid-template-columns:repeat(2,minmax(0,1fr));
                gap:10px;
                width:100%;
                margin-bottom:10px;
            }

            #inboxConversationActionRow > button,
            #inboxConversationActionRow > .btn {
                width:100% !important;
                min-width:0;
                margin:0 !important;
            }

            #inboxUxSubtabs {
                margin-bottom:14px;
            }

            @media (max-width:520px) {
                .portal-ux-segmented {
                    gap:6px;
                }

                .portal-ux-segmented button {
                    padding:10px 6px;
                    font-size:.78rem;
                }

                #inboxConversationActionRow {
                    gap:8px;
                }

                #inboxConversationActionRow > button,
                #inboxConversationActionRow > .btn {
                    padding-left:6px !important;
                    padding-right:6px !important;
                    font-size:.78rem;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function makeSegmentedButton(label, value, handler) {
        const button = document.createElement('button');

        button.type = 'button';
        button.dataset.value = value;
        button.textContent = label;
        button.setAttribute('role', 'tab');
        button.setAttribute('aria-selected', 'false');

        button.addEventListener('click', handler);

        return button;
    }

    function setSelected(group, value) {
        if (!group) return;

        group.querySelectorAll('button[data-value]').forEach(button => {
            const selected = button.dataset.value === value;

            if (
                button.classList.contains('active') !==
                selected
            ) {
                button.classList.toggle(
                    'active',
                    selected
                );
            }

            if (
                button.getAttribute('aria-selected') !==
                String(selected)
            ) {
                button.setAttribute(
                    'aria-selected',
                    String(selected)
                );
            }
        });
    }

    function setVisible(element, visible) {
        if (!element) return;

        if (
            element.classList.contains('portal-ux-hidden') ===
            visible
        ) {
            element.classList.toggle(
                'portal-ux-hidden',
                !visible
            );
        }

        if (element.hidden === visible) {
            element.hidden = !visible;
        }
    }

    function relabelCommunicationsNavigation() {
        document
            .querySelectorAll(
                '[data-target="communicationsAdminTab"], ' +
                '[onclick*="communicationsAdminTab"]'
            )
            .forEach(button => {
                if (
                    button.tagName === 'BUTTON' &&
                    normalizedText(button) !==
                        '💬 Communications'
                ) {
                    button.textContent =
                        '💬 Communications';
                }
            });

        document
            .querySelectorAll(
                'label'
            )
            .forEach(label => {
                const checkbox =
                    label.querySelector(
                        'input[value="access_communications"]'
                    );

                if (
                    checkbox &&
                    normalizedText(label) ===
                        'Broadcasts'
                ) {
                    label.lastChild.textContent =
                        ' Communications';
                }
            });
    }

    function getCommunicationsCards() {
        const section =
            byId('communicationsBroadcastSection');

        const broadcastForm =
            byId('broadcastForm');

        const historyContainer =
            byId('broadcastHistoryContainer');

        const member =
            byId('memberBroadcastCard');

        const direct =
            byId('directConversationsCard');

        return {
            section,
            broadcast:
                broadcastForm &&
                broadcastForm.closest('.card'),
            history:
                historyContainer &&
                historyContainer.closest('.card'),
            member,
            direct
        };
    }

    function applyCommunicationsView(cards) {
        const controls =
            byId('communicationsUxControls');

        if (!controls) return;

        const primary =
            byId('communicationsUxPrimary');

        const receiveTabs =
            byId('communicationsUxReceiveTabs');

        const sendTabs =
            byId('communicationsUxSendTabs');

        setSelected(
            primary,
            communicationsState.mode
        );

        setVisible(
            receiveTabs,
            communicationsState.mode ===
                'receive'
        );

        setVisible(
            sendTabs,
            communicationsState.mode ===
                'send'
        );

        setSelected(
            receiveTabs,
            communicationsState.receive
        );

        setSelected(
            sendTabs,
            communicationsState.send
        );

        const showDirect =
            communicationsState.mode ===
                'receive' &&
            communicationsState.receive ===
                'direct';

        const showHistory =
            communicationsState.mode ===
                'receive' &&
            communicationsState.receive ===
                'history';

        const showBroadcast =
            communicationsState.mode ===
                'send' &&
            communicationsState.send ===
                'broadcast';

        const showMember =
            communicationsState.mode ===
                'send' &&
            communicationsState.send ===
                'member';

        setVisible(
            cards.direct,
            showDirect
        );

        setVisible(
            cards.history,
            showHistory
        );

        setVisible(
            cards.broadcast,
            showBroadcast
        );

        setVisible(
            cards.member,
            showMember
        );

        if (
            showHistory &&
            root.V4Communications &&
            typeof root.V4Communications.loadHistory ===
                'function'
        ) {
            void root.V4Communications.loadHistory();
        }
    }

    function ensureCommunicationsUi() {
        const tab =
            byId('communicationsAdminTab');

        const cards =
            getCommunicationsCards();

        if (
            !tab ||
            !cards.section ||
            !cards.broadcast ||
            !cards.history ||
            !cards.member ||
            !cards.direct
        ) {
            return false;
        }

        let controls =
            byId('communicationsUxControls');

        if (!controls) {
            controls =
                document.createElement('div');

            controls.id =
                'communicationsUxControls';

            controls.className =
                'card portal-ux-controls';

            controls.innerHTML = `
                <div
                    id="communicationsUxPrimary"
                    class="portal-ux-segmented portal-ux-primary-tabs"
                    role="tablist"
                    aria-label="Communications direction">
                </div>

                <div
                    id="communicationsUxReceiveTabs"
                    class="portal-ux-segmented portal-ux-subtabs"
                    role="tablist"
                    aria-label="Receive communications">
                </div>

                <div
                    id="communicationsUxSendTabs"
                    class="portal-ux-segmented portal-ux-subtabs"
                    role="tablist"
                    aria-label="Send communications">
                </div>
            `;

            cards.section.insertAdjacentElement(
                'beforebegin',
                controls
            );

            const primary =
                byId('communicationsUxPrimary');

            primary.append(
                makeSegmentedButton(
                    '📥 Receive',
                    'receive',
                    () => {
                        communicationsState.mode =
                            'receive';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                ),
                makeSegmentedButton(
                    '📤 Send',
                    'send',
                    () => {
                        communicationsState.mode =
                            'send';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                )
            );

            const receive =
                byId(
                    'communicationsUxReceiveTabs'
                );

            receive.append(
                makeSegmentedButton(
                    '💬 Direct Conversations',
                    'direct',
                    () => {
                        communicationsState.receive =
                            'direct';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                ),
                makeSegmentedButton(
                    '📢 Broadcast History',
                    'history',
                    () => {
                        communicationsState.receive =
                            'history';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                )
            );

            const send =
                byId(
                    'communicationsUxSendTabs'
                );

            send.append(
                makeSegmentedButton(
                    '📣 Broadcast Engine',
                    'broadcast',
                    () => {
                        communicationsState.send =
                            'broadcast';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                ),
                makeSegmentedButton(
                    '👤 Direct Member Message',
                    'member',
                    () => {
                        communicationsState.send =
                            'member';

                        applyCommunicationsView(
                            getCommunicationsCards()
                        );
                    }
                )
            );
        }

        applyCommunicationsView(cards);
        return true;
    }

    function applyInboxView(
        updatesRegion,
        privateContent
    ) {
        const tabs =
            byId('inboxUxSubtabs');

        if (
            !tabs ||
            !updatesRegion ||
            !privateContent
        ) {
            return;
        }

        setSelected(
            tabs,
            inboxState.view
        );

        setVisible(
            updatesRegion,
            inboxState.view ===
                'updates'
        );

        setVisible(
            privateContent,
            inboxState.view ===
                'private'
        );

        if (
            inboxState.view ===
                'updates' &&
            root.V4Communications &&
            typeof root.V4Communications.loadInbox ===
                'function'
        ) {
            void root.V4Communications.loadInbox();
        }
    }

    function ensureInboxUi() {
        const inboxRoot =
            byId('inboxTab');

        const updatesRegion =
            byId('inboxContainer');

        const panel =
            byId(
                'directInboxConversationPanel'
            );

        if (
            !inboxRoot ||
            !updatesRegion ||
            !panel ||
            !inboxRoot.contains(
                updatesRegion
            ) ||
            !inboxRoot.contains(
                panel
            )
        ) {
            return false;
        }

        const actions =
            panel.querySelector(
                '.direct-inbox-actions'
            );

        const compose =
            byId('directInboxCompose');

        const conversationList =
            byId(
                'directInboxConversationList'
            );

        if (
            !actions ||
            !compose ||
            !conversationList
        ) {
            return false;
        }

        /*
         * The B4 conversation panel may originally be rendered
         * inside the Updates area.  Pull the panel out so that
         * its action buttons and nested tabs remain visible while
         * Updates and Private Conversations switch independently.
         */
        const updatesParent =
            updatesRegion.parentElement;

        if (!updatesParent) {
            return false;
        }

        if (
            panel.parentElement !==
                updatesParent ||
            panel.nextElementSibling !==
                updatesRegion
        ) {
            updatesParent.insertBefore(
                panel,
                updatesRegion
            );
        }

        let tabs =
            byId('inboxUxSubtabs');

        if (!tabs) {
            tabs =
                document.createElement(
                    'div'
                );

            tabs.id =
                'inboxUxSubtabs';

            tabs.className =
                'portal-ux-segmented portal-ux-subtabs';

            tabs.setAttribute(
                'role',
                'tablist'
            );

            tabs.setAttribute(
                'aria-label',
                'Inbox content'
            );

            tabs.append(
                makeSegmentedButton(
                    '🔔 Updates',
                    'updates',
                    () => {
                        inboxState.view =
                            'updates';

                        applyInboxView(
                            updatesRegion,
                            byId(
                                'directInboxPrivateContent'
                            )
                        );
                    }
                ),
                makeSegmentedButton(
                    '💬 Private Conversations',
                    'private',
                    () => {
                        inboxState.view =
                            'private';

                        applyInboxView(
                            updatesRegion,
                            byId(
                                'directInboxPrivateContent'
                            )
                        );
                    }
                )
            );

            actions.insertAdjacentElement(
                'afterend',
                tabs
            );
        }

        let privateContent =
            byId(
                'directInboxPrivateContent'
            );

        if (!privateContent) {
            privateContent =
                document.createElement(
                    'div'
                );

            privateContent.id =
                'directInboxPrivateContent';

            /*
             * Preserve all B4-owned nodes and their existing
             * listeners.  Only move them into a view wrapper.
             */
            const movable =
                Array.from(
                    panel.children
                ).filter(
                    child =>
                        child !== actions &&
                        child !== tabs
                );

            for (
                const child
                of movable
            ) {
                privateContent.appendChild(
                    child
                );
            }

            panel.appendChild(
                privateContent
            );
        }

        /*
         * Message Admin / Contact Support stay permanently above
         * the nested tabs.  Starting either action automatically
         * opens the Private Conversations view.
         */
        if (
            actions.dataset
                .communicationsInboxUxBound !==
            '1'
        ) {
            actions.dataset
                .communicationsInboxUxBound =
                '1';

            actions.addEventListener(
                'click',
                event => {
                    const button =
                        event.target.closest(
                            '.direct-inbox-action'
                        );

                    if (
                        !button ||
                        !actions.contains(
                            button
                        )
                    ) {
                        return;
                    }

                    inboxState.view =
                        'private';

                    requestAnimationFrame(
                        () => {
                            applyInboxView(
                                updatesRegion,
                                privateContent
                            );
                        }
                    );
                }
            );
        }

        applyInboxView(
            updatesRegion,
            privateContent
        );

        return true;
    }

    function ensureUi() {
        scheduled = false;

        installStyles();
        relabelCommunicationsNavigation();
        ensureCommunicationsUi();
        ensureInboxUi();
    }

    function scheduleEnsureUi() {
        if (scheduled) {
            return;
        }

        scheduled = true;

        requestAnimationFrame(
            ensureUi
        );
    }

    const originalSwitchTab =
        root.switchTab;

    if (
        typeof originalSwitchTab ===
        'function' &&
        !originalSwitchTab
            .__communicationsInboxUxWrapped
    ) {
        const wrapped =
            function wrappedSwitchTab(
                tabId,
                ...args
            ) {
                const result =
                    originalSwitchTab.call(
                        this,
                        tabId,
                        ...args
                    );

                if (
                    tabId ===
                        'communicationsAdminTab' ||
                    tabId ===
                        'inboxTab'
                ) {
                    scheduleEnsureUi();
                }

                return result;
            };

        wrapped.__communicationsInboxUxWrapped =
            true;

        root.switchTab =
            wrapped;
    }

    const observer =
        new MutationObserver(
            () => {
                scheduleEnsureUi();
            }
        );

    if (document.body) {
        observer.observe(
            document.body,
            {
                childList:true,
                subtree:true
            }
        );
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            scheduleEnsureUi,
            {
                once:true
            }
        );
    } else {
        scheduleEnsureUi();
    }

    root.CommunicationsInboxUx = {
        refresh:
            scheduleEnsureUi
    };
})(window);
