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
                border-color:#7c3aed;
                background:#f5f3ff;
                color:#6d28d9;
                box-shadow:0 0 0 1px rgba(124,58,237,.06);
            }

            .portal-ux-primary-tabs button.active,
            .portal-ux-primary-tabs button[aria-selected="true"] {
                background:#7c3aed;
                border-color:#7c3aed;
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

    function findButtonByText(rootElement, phrase) {
        if (!rootElement) return null;

        return Array.from(
            rootElement.querySelectorAll(
                'button, .btn, [role="button"]'
            )
        ).find(
            element =>
                normalizedText(element)
                    .toLowerCase()
                    .includes(
                        phrase.toLowerCase()
                    )
        ) || null;
    }

    function inboxRegionFromElement(
        element,
        inboxRoot,
        actionRow
    ) {
        if (!element) return null;

        const card =
            typeof element.closest ===
                'function'
                ? element.closest('.card')
                : null;

        if (
            card &&
            inboxRoot.contains(card) &&
            !(
                actionRow &&
                card.contains(actionRow)
            )
        ) {
            return card;
        }

        return element;
    }

    function findPrivateInboxElement(
        inboxRoot
    ) {
        for (
            const id
            of PRIVATE_CANDIDATE_IDS
        ) {
            const element =
                byId(id);

            if (
                element &&
                inboxRoot.contains(element) &&
                !(
                    element.matches &&
                    element.matches(
                        'button,input,textarea,form'
                    )
                )
            ) {
                return element;
            }
        }

        const idCandidates =
            Array.from(
                inboxRoot.querySelectorAll(
                    '[id]'
                )
            )
            .filter(element => {
                const id =
                    element.id.toLowerCase();

                return (
                    id.includes('conversation') &&
                    !element.matches(
                        'button,input,textarea,form'
                    )
                );
            })
            .sort((a, b) => {
                const score = element => {
                    const id =
                        element.id.toLowerCase();

                    if (id.includes('card')) return 0;
                    if (id.includes('section')) return 1;
                    if (id.includes('container')) return 2;
                    if (id.includes('list')) return 3;

                    return 4;
                };

                return score(a) - score(b);
            });

        if (idCandidates.length) {
            return idCandidates[0];
        }

        const headings =
            Array.from(
                inboxRoot.querySelectorAll(
                    'h1,h2,h3,h4,strong'
                )
            );

        const heading =
            headings.find(element =>
                normalizedText(element)
                    .toLowerCase()
                    .includes(
                        'private conversation'
                    )
            );

        if (heading) {
            return (
                heading.closest('.card') ||
                heading.parentElement
            );
        }

        return null;
    }

    function applyInboxView(
        updatesRegion,
        privateRegion
    ) {
        const tabs =
            byId('inboxUxSubtabs');

        if (!tabs) return;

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
            privateRegion,
            inboxState.view ===
                'private'
        );
    }

    function ensureInboxUi() {
        const inboxRoot =
            byId('inboxTab');

        if (!inboxRoot) {
            return false;
        }

        const messageAdmin =
            findButtonByText(
                inboxRoot,
                'Message Admin'
            );

        const contactSupport =
            findButtonByText(
                inboxRoot,
                'Contact Support'
            );

        const updatesElement =
            byId(UPDATES_ID);

        const privateElement =
            findPrivateInboxElement(
                inboxRoot
            );

        if (
            !messageAdmin ||
            !contactSupport ||
            !updatesElement ||
            !privateElement
        ) {
            return false;
        }

        let actionRow =
            byId(
                'inboxConversationActionRow'
            );

        let updatesRegion =
            inboxRegionFromElement(
                updatesElement,
                inboxRoot,
                actionRow
            );

        let privateRegion =
            inboxRegionFromElement(
                privateElement,
                inboxRoot,
                actionRow
            );

        if (
            updatesRegion ===
            privateRegion
        ) {
            updatesRegion =
                updatesElement;

            privateRegion =
                privateElement;
        }

        if (
            !updatesRegion ||
            !privateRegion ||
            updatesRegion ===
                privateRegion
        ) {
            return false;
        }

        if (!actionRow) {
            actionRow =
                document.createElement('div');

            actionRow.id =
                'inboxConversationActionRow';

            actionRow.setAttribute(
                'aria-label',
                'Start a private conversation'
            );

            const anchorCard =
                messageAdmin.closest('.card');

            if (
                anchorCard &&
                anchorCard.parentElement &&
                inboxRoot.contains(
                    anchorCard
                )
            ) {
                anchorCard.parentElement
                    .insertBefore(
                        actionRow,
                        anchorCard
                    );
            } else {
                inboxRoot.insertBefore(
                    actionRow,
                    inboxRoot.firstChild
                );
            }

            actionRow.append(
                messageAdmin,
                contactSupport
            );
        } else {
            if (
                messageAdmin.parentElement !==
                actionRow
            ) {
                actionRow.appendChild(
                    messageAdmin
                );
            }

            if (
                contactSupport.parentElement !==
                actionRow
            ) {
                actionRow.appendChild(
                    contactSupport
                );
            }
        }

        let tabs =
            byId('inboxUxSubtabs');

        if (!tabs) {
            tabs =
                document.createElement('div');

            tabs.id =
                'inboxUxSubtabs';

            tabs.className =
                'portal-ux-segmented';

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
                            privateRegion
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
                            privateRegion
                        );
                    }
                )
            );

            actionRow.insertAdjacentElement(
                'afterend',
                tabs
            );
        }

        /*
         * Regions may have been wrapped or re-rendered
         * since the first installation, so resolve them
         * again before applying visibility.
         */
        updatesRegion =
            inboxRegionFromElement(
                byId(UPDATES_ID),
                inboxRoot,
                actionRow
            );

        privateRegion =
            inboxRegionFromElement(
                findPrivateInboxElement(
                    inboxRoot
                ),
                inboxRoot,
                actionRow
            );

        if (
            updatesRegion &&
            privateRegion &&
            updatesRegion !==
                privateRegion
        ) {
            applyInboxView(
                updatesRegion,
                privateRegion
            );
        }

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
