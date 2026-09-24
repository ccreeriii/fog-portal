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
        view: 'private'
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

            .portal-pagination-hidden {
                display:none !important;
            }

            .portal-pagination {
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:12px;
                flex-wrap:wrap;
                margin:12px 0;
                padding:10px 12px;
                border:1px solid var(--border-color,#E2E8F0);
                border-radius:10px;
                background:#fff;
            }

            .portal-pagination-size {
                display:flex;
                align-items:center;
                gap:8px;
                flex-wrap:wrap;
                color:var(--text-muted,#64748B);
                font-size:.82rem;
            }

            .portal-pagination-size label {
                display:flex;
                align-items:center;
                gap:7px;
            }

            .portal-pagination-label {
                color:var(--text-main,#0F172A);
                font-weight:750;
            }

            .portal-pagination-select {
                min-width:64px;
                height:34px;
                padding:4px 8px;
                border:1px solid var(--border-color,#E2E8F0);
                border-radius:8px;
                background:#fff;
                color:var(--text-main,#0F172A);
                font:inherit;
                font-weight:700;
            }

            .portal-pagination-select:focus {
                outline:2px solid rgba(255,107,0,.18);
                border-color:var(--primary,#FF6B00);
            }

            .portal-pagination-count {
                white-space:nowrap;
            }

            .portal-pagination-nav {
                display:flex;
                align-items:center;
                gap:8px;
            }

            .portal-pagination-page {
                min-width:88px;
                text-align:center;
                color:var(--text-muted,#64748B);
                font-size:.8rem;
                font-weight:700;
            }

            .portal-pagination-nav button:not(:disabled) {
                border-color:var(--primary,#FF6B00);
                color:var(--primary-hover,#E05D00);
            }

            .portal-pagination-nav button:disabled {
                opacity:.45;
                cursor:not-allowed;
            }

            #inboxUxUpdatesContent,
            #directInboxPrivateContent {
                width:100%;
            }

            #inboxUxUpdateFilters {
                margin-bottom:10px;
            }

            @media (max-width:520px) {
                .portal-pagination {
                    flex-direction:column;
                    align-items:stretch;
                }

                .portal-pagination-size {
                    justify-content:space-between;
                }

                .portal-pagination-nav {
                    display:grid;
                    grid-template-columns:1fr auto 1fr;
                    width:100%;
                }

                .portal-pagination-nav button {
                    width:100%;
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

        ensureListPagination(
            byId('directConversationsList'),
            'communicationsDirect',
            'Direct conversations'
        );

        ensureListPagination(
            byId('broadcastHistoryContainer'),
            'communicationsHistory',
            'Broadcast history'
        );

        return true;
    }

    const paginationState = {
        communicationsDirect: {
            page: 1,
            size: 10
        },
        communicationsHistory: {
            page: 1,
            size: 10
        },
        inboxPrivate: {
            page: 1,
            size: 10
        },
        inboxUpdates: {
            page: 1,
            size: 10
        }
    };

    const paginationObservers =
        new WeakMap();

    function paginationControlId(key) {
        return `portalPagination_${key}`;
    }

    function getPaginationItems(container) {
        if (!container) {
            return [];
        }

        const children =
            Array.from(
                container.children
            );

        /*
         * Remove only our own page-hiding class.
         * Existing application filtering such as
         * All / Unread remains authoritative.
         */
        children.forEach(element => {
            element.classList.remove(
                'portal-pagination-hidden'
            );
        });

        return children.filter(element => {
            if (element.hidden) {
                return false;
            }

            return (
                window
                    .getComputedStyle(element)
                    .display !== 'none'
            );
        });
    }

    function renderPagination(
        container,
        key
    ) {
        const state =
            paginationState[key];

        const controls =
            byId(
                paginationControlId(key)
            );

        if (
            !container ||
            !state ||
            !controls
        ) {
            return;
        }

        const items =
            getPaginationItems(
                container
            );

        const total =
            items.length;

        const pages =
            Math.max(
                1,
                Math.ceil(
                    total / state.size
                )
            );

        state.page =
            Math.min(
                Math.max(
                    1,
                    state.page
                ),
                pages
            );

        const first =
            (state.page - 1) *
            state.size;

        const last =
            first +
            state.size;

        items.forEach(
            (element, index) => {
                element.classList.toggle(
                    'portal-pagination-hidden',
                    !(
                        index >= first &&
                        index < last
                    )
                );
            }
        );

        const select =
            controls.querySelector(
                'select'
            );

        const previous =
            controls.querySelector(
                '[data-page-action="previous"]'
            );

        const next =
            controls.querySelector(
                '[data-page-action="next"]'
            );

        const pageLabel =
            controls.querySelector(
                '[data-page-label]'
            );

        const countLabel =
            controls.querySelector(
                '[data-entry-count]'
            );

        if (select) {
            select.value =
                String(state.size);
        }

        if (previous) {
            previous.disabled =
                state.page <= 1;
        }

        if (next) {
            next.disabled =
                state.page >= pages;
        }

        if (pageLabel) {
            pageLabel.textContent =
                `Page ${state.page} of ${pages}`;
        }

        if (countLabel) {
            countLabel.textContent =
                `${total} ${
                    total === 1
                        ? 'entry'
                        : 'entries'
                }`;
        }
    }

    function refreshPagination(
        key,
        reset = false
    ) {
        const controls =
            byId(
                paginationControlId(key)
            );

        if (!controls) {
            return;
        }

        const container =
            byId(
                controls.dataset.containerId
            );

        if (!container) {
            return;
        }

        if (reset) {
            paginationState[key].page =
                1;
        }

        renderPagination(
            container,
            key
        );
    }

    function ensureListPagination(
        container,
        key,
        label
    ) {
        if (
            !container ||
            !container.id ||
            !paginationState[key]
        ) {
            return false;
        }

        let controls =
            byId(
                paginationControlId(key)
            );

        if (!controls) {
            controls =
                document.createElement(
                    'div'
                );

            controls.id =
                paginationControlId(key);

            controls.className =
                'portal-pagination';

            controls.dataset.containerId =
                container.id;

            controls.innerHTML = `
                <div class="portal-pagination-size">
                    <label>
                        <span class="portal-pagination-label">
                            ${label}
                        </span>

                        <select
                            class="portal-pagination-select"
                            aria-label="${label} entries per page">
                            <option value="10">10</option>
                            <option value="25">25</option>
                            <option value="50">50</option>
                        </select>

                        <span>per page</span>
                    </label>

                    <span
                        class="portal-pagination-count"
                        data-entry-count>
                    </span>
                </div>

                <div class="portal-pagination-nav">
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-page-action="previous">
                        Previous
                    </button>

                    <span
                        class="portal-pagination-page"
                        data-page-label>
                        Page 1 of 1
                    </span>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-page-action="next">
                        Next
                    </button>
                </div>
            `;

            container.insertAdjacentElement(
                'beforebegin',
                controls
            );

            const select =
                controls.querySelector(
                    'select'
                );

            const previous =
                controls.querySelector(
                    '[data-page-action="previous"]'
                );

            const next =
                controls.querySelector(
                    '[data-page-action="next"]'
                );

            select.addEventListener(
                'change',
                () => {
                    const value =
                        Number(
                            select.value
                        );

                    if (
                        ![
                            10,
                            25,
                            50
                        ].includes(value)
                    ) {
                        select.value =
                            String(
                                paginationState[key]
                                    .size
                            );

                        return;
                    }

                    paginationState[key].size =
                        value;

                    paginationState[key].page =
                        1;

                    renderPagination(
                        container,
                        key
                    );
                }
            );

            previous.addEventListener(
                'click',
                () => {
                    paginationState[key].page =
                        Math.max(
                            1,
                            paginationState[key]
                                .page - 1
                        );

                    renderPagination(
                        container,
                        key
                    );
                }
            );

            next.addEventListener(
                'click',
                () => {
                    paginationState[key].page +=
                        1;

                    renderPagination(
                        container,
                        key
                    );
                }
            );
        }

        if (
            !paginationObservers.has(
                container
            )
        ) {
            const observer =
                new MutationObserver(
                    mutations => {
                        const changed =
                            mutations.some(
                                mutation =>
                                    mutation.type ===
                                        'childList' &&
                                    mutation.target ===
                                        container
                            );

                        if (!changed) {
                            return;
                        }

                        paginationState[key].page =
                            1;

                        requestAnimationFrame(
                            () => {
                                renderPagination(
                                    container,
                                    key
                                );
                            }
                        );
                    }
                );

            observer.observe(
                container,
                {
                    childList:true
                }
            );

            paginationObservers.set(
                container,
                observer
            );
        }

        renderPagination(
            container,
            key
        );

        return true;
    }

    function findInboxUpdateFilters(
        inboxView
    ) {
        if (!inboxView) {
            return null;
        }

        const buttons =
            Array.from(
                inboxView.querySelectorAll(
                    'button'
                )
            );

        const allButton =
            buttons.find(
                button =>
                    normalizedText(button)
                        .toLowerCase() ===
                    'all'
            );

        const unreadButton =
            buttons.find(
                button =>
                    normalizedText(button)
                        .toLowerCase() ===
                    'unread'
            );

        if (
            !allButton ||
            !unreadButton
        ) {
            return null;
        }

        if (
            allButton.parentElement ===
            unreadButton.parentElement
        ) {
            return allButton.parentElement;
        }

        let wrapper =
            byId(
                'inboxUxUpdateFilters'
            );

        if (!wrapper) {
            wrapper =
                document.createElement(
                    'div'
                );

            wrapper.id =
                'inboxUxUpdateFilters';

            wrapper.append(
                allButton,
                unreadButton
            );
        }

        return wrapper;
    }

    function applyInboxView(
        privatePane,
        updatesPane
    ) {
        const tabs =
            byId(
                'inboxUxSubtabs'
            );

        if (
            !tabs ||
            !privatePane ||
            !updatesPane
        ) {
            return;
        }

        setSelected(
            tabs,
            inboxState.view
        );

        setVisible(
            privatePane,
            inboxState.view ===
                'private'
        );

        setVisible(
            updatesPane,
            inboxState.view ===
                'updates'
        );

        if (
            inboxState.view ===
                'private'
        ) {
            refreshPagination(
                'inboxPrivate'
            );
        } else {
            requestAnimationFrame(
                () => {
                    refreshPagination(
                        'inboxUpdates'
                    );
                }
            );
        }
    }

    function ensureInboxUi() {
        const inboxRoot =
            byId('inboxTab');

        const inboxView =
            byId(
                'inboxNotificationsView'
            );

        const updatesContainer =
            byId(
                'inboxContainer'
            );

        const panel =
            byId(
                'directInboxConversationPanel'
            );

        if (
            !inboxRoot ||
            !inboxView ||
            !updatesContainer ||
            !panel
        ) {
            return false;
        }

        const actions =
            panel.querySelector(
                '.direct-inbox-actions'
            );

        const compose =
            byId(
                'directInboxCompose'
            );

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
         * Message Admin / Contact Support stay permanently
         * above the nested Inbox tabs.
         */
        if (
            panel.parentElement !==
            inboxView
        ) {
            inboxView.insertBefore(
                panel,
                updatesContainer
            );
        }

        let tabs =
            byId(
                'inboxUxSubtabs'
            );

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
                    '💬 Private Conversations',
                    'private',
                    () => {
                        inboxState.view =
                            'private';

                        applyInboxView(
                            byId(
                                'directInboxPrivateContent'
                            ),
                            byId(
                                'inboxUxUpdatesContent'
                            )
                        );
                    }
                ),

                makeSegmentedButton(
                    '🔔 Updates',
                    'updates',
                    () => {
                        inboxState.view =
                            'updates';

                        applyInboxView(
                            byId(
                                'directInboxPrivateContent'
                            ),
                            byId(
                                'inboxUxUpdatesContent'
                            )
                        );

                        if (
                            root.V4Communications &&
                            typeof root
                                .V4Communications
                                .loadInbox ===
                                'function'
                        ) {
                            void root
                                .V4Communications
                                .loadInbox();
                        }
                    }
                )
            );

            actions.insertAdjacentElement(
                'afterend',
                tabs
            );
        }

        let privatePane =
            byId(
                'directInboxPrivateContent'
            );

        if (!privatePane) {
            privatePane =
                document.createElement(
                    'div'
                );

            privatePane.id =
                'directInboxPrivateContent';

            const movable =
                Array.from(
                    panel.children
                ).filter(
                    child =>
                        child !== actions &&
                        child !== tabs
                );

            movable.forEach(
                child => {
                    privatePane.appendChild(
                        child
                    );
                }
            );

            panel.appendChild(
                privatePane
            );
        }

        let updatesPane =
            byId(
                'inboxUxUpdatesContent'
            );

        if (!updatesPane) {
            updatesPane =
                document.createElement(
                    'div'
                );

            updatesPane.id =
                'inboxUxUpdatesContent';

            panel.appendChild(
                updatesPane
            );
        }

        /*
         * All / Unread belongs only to Updates.
         */
        const filters =
            findInboxUpdateFilters(
                inboxView
            );

        if (
            filters &&
            filters.parentElement !==
                updatesPane
        ) {
            updatesPane.appendChild(
                filters
            );
        }

        if (
            updatesContainer.parentElement !==
                updatesPane
        ) {
            updatesPane.appendChild(
                updatesContainer
            );
        }

        ensureListPagination(
            conversationList,
            'inboxPrivate',
            'Private conversations'
        );

        ensureListPagination(
            updatesContainer,
            'inboxUpdates',
            'Updates'
        );

        /*
         * All / Unread change => Updates page 1.
         */
        if (
            filters &&
            filters.dataset
                .paginationResetBound !==
                '1'
        ) {
            filters.dataset
                .paginationResetBound =
                '1';

            filters.addEventListener(
                'click',
                event => {
                    const button =
                        event.target.closest(
                            'button'
                        );

                    if (!button) {
                        return;
                    }

                    const label =
                        normalizedText(button)
                            .toLowerCase();

                    if (
                        label !== 'all' &&
                        label !== 'unread'
                    ) {
                        return;
                    }

                    paginationState
                        .inboxUpdates.page =
                        1;

                    requestAnimationFrame(
                        () => {
                            refreshPagination(
                                'inboxUpdates',
                                true
                            );
                        }
                    );
                }
            );
        }

        /*
         * Message Admin / Contact Support automatically
         * switch to Private Conversations.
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
                                privatePane,
                                updatesPane
                            );
                        }
                    );
                }
            );
        }

        applyInboxView(
            privatePane,
            updatesPane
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
