'use strict';

(function communicationsUx(root) {
    const state = {
        mode: 'receive',
        receive: 'direct',
        send: 'broadcast'
    };

    const pageState = {
        direct: { page: 1, size: 10 },
        history: { page: 1, size: 10 }
    };

    const listObservers = new WeakMap();

    let observer = null;
    let scheduled = false;

    function byId(id) {
        return document.getElementById(id);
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
                border:1px solid var(--border-color,#E2E8F0);
                border-radius:10px;
                background:#FFF;
                color:var(--text-main,#0F172A);
                padding:11px 10px;
                font:inherit;
                font-weight:750;
                cursor:pointer;
            }

            .portal-ux-segmented button.active,
            .portal-ux-segmented button[aria-selected="true"] {
                border-color:var(--primary,#FF6B00);
                background:#FFF3E8;
                color:var(--primary-hover,#E05D00);
            }

            .portal-ux-primary-tabs button.active,
            .portal-ux-primary-tabs button[aria-selected="true"] {
                background:var(--primary,#FF6B00);
                border-color:var(--primary,#FF6B00);
                color:#FFF;
            }

            #communicationsUxControls {
                margin-bottom:14px;
            }

            .communications-page-hidden {
                display:none !important;
            }

            .communications-pagination {
                display:flex;
                justify-content:space-between;
                align-items:center;
                gap:10px;
                flex-wrap:wrap;
                margin:12px 0;
                padding:10px 12px;
                background:#FFF;
                border:1px solid var(--border-color,#E2E8F0);
                border-radius:10px;
            }

            .communications-pagination-left,
            .communications-pagination-right {
                display:flex;
                align-items:center;
                gap:8px;
                flex-wrap:wrap;
            }

            .communications-pagination select {
                min-width:64px;
                height:34px;
                padding:4px 8px;
                border:1px solid var(--border-color,#E2E8F0);
                border-radius:8px;
                background:#FFF;
                font:inherit;
                font-weight:700;
            }

            .communications-pagination-label {
                color:var(--text-muted,#64748B);
                font-size:.8rem;
                font-weight:700;
            }

            .communications-pagination button:not(:disabled) {
                border-color:var(--primary,#FF6B00);
                color:var(--primary-hover,#E05D00);
            }

            .communications-pagination button:disabled {
                opacity:.45;
                cursor:not-allowed;
            }

            @media (max-width:520px) {
                .communications-pagination {
                    flex-direction:column;
                    align-items:stretch;
                }

                .communications-pagination-right {
                    display:grid;
                    grid-template-columns:1fr auto 1fr;
                }

                .communications-pagination-right button {
                    width:100%;
                }
            }
        `;

        document.head.appendChild(style);
    }

    function makeTab(label, value, handler) {
        const button = document.createElement('button');

        button.type = 'button';
        button.dataset.value = value;
        button.setAttribute('role', 'tab');
        button.textContent = label;

        button.addEventListener('click', handler);

        return button;
    }

    function selectTab(container, value) {
        if (!container) return;

        container
            .querySelectorAll('button[data-value]')
            .forEach(button => {
                const active =
                    button.dataset.value === value;

                button.classList.toggle(
                    'active',
                    active
                );

                button.setAttribute(
                    'aria-selected',
                    active ? 'true' : 'false'
                );
            });
    }

    function show(element, visible) {
        if (!element) return;

        element.style.display =
            visible ? '' : 'none';
    }

    function cards() {
        const section =
            byId('communicationsBroadcastSection');

        const broadcastForm =
            byId('broadcastForm');

        const history =
            byId('broadcastHistoryContainer');

        return {
            section,

            broadcast:
                broadcastForm &&
                broadcastForm.closest('.card'),

            history:
                history &&
                history.closest('.card'),

            direct:
                byId('directConversationsCard'),

            member:
                byId('memberBroadcastCard')
        };
    }

    function relabelNavigation() {
        document
            .querySelectorAll(
                '[onclick*="communicationsAdminTab"],' +
                '[data-target="communicationsAdminTab"]'
            )
            .forEach(element => {
                const text =
                    (element.textContent || '')
                        .trim();

                if (
                    /broadcast/i.test(text) ||
                    /communications/i.test(text)
                ) {
                    element.textContent =
                        '💬 Communications';
                }
            });
    }

    function paginationId(key) {
        return `communicationsPagination_${key}`;
    }

    function renderPagination(key) {
        const controls =
            byId(paginationId(key));

        const current =
            pageState[key];

        if (!controls || !current) {
            return;
        }

        const container =
            byId(
                controls.dataset.container
            );

        if (!container) {
            return;
        }

        const items =
            Array.from(container.children);

        items.forEach(item => {
            item.classList.remove(
                'communications-page-hidden'
            );
        });

        const total = items.length;

        const pages =
            Math.max(
                1,
                Math.ceil(
                    total / current.size
                )
            );

        current.page =
            Math.min(
                Math.max(1, current.page),
                pages
            );

        const start =
            (current.page - 1) *
            current.size;

        const end =
            start + current.size;

        items.forEach(
            (item, index) => {
                item.classList.toggle(
                    'communications-page-hidden',
                    index < start ||
                    index >= end
                );
            }
        );

        const select =
            controls.querySelector('select');

        const previous =
            controls.querySelector(
                '[data-action="previous"]'
            );

        const next =
            controls.querySelector(
                '[data-action="next"]'
            );

        const label =
            controls.querySelector(
                '[data-page-label]'
            );

        const count =
            controls.querySelector(
                '[data-entry-count]'
            );

        if (select) {
            select.value =
                String(current.size);
        }

        if (previous) {
            previous.disabled =
                current.page <= 1;
        }

        if (next) {
            next.disabled =
                current.page >= pages;
        }

        if (label) {
            label.textContent =
                `Page ${current.page} of ${pages}`;
        }

        if (count) {
            count.textContent =
                `${total} ${
                    total === 1
                        ? 'entry'
                        : 'entries'
                }`;
        }
    }

    function ensurePagination(
        container,
        key,
        title
    ) {
        if (
            !container ||
            !container.id ||
            !pageState[key]
        ) {
            return;
        }

        let controls =
            byId(paginationId(key));

        if (!controls) {
            controls =
                document.createElement('div');

            controls.id =
                paginationId(key);

            controls.className =
                'communications-pagination';

            controls.dataset.container =
                container.id;

            controls.innerHTML = `
                <div class="communications-pagination-left">
                    <strong>${title}</strong>

                    <select
                        aria-label="${title} per page">
                        <option value="10">10</option>
                        <option value="25">25</option>
                        <option value="50">50</option>
                    </select>

                    <span class="communications-pagination-label">
                        per page
                    </span>

                    <span
                        class="communications-pagination-label"
                        data-entry-count>
                    </span>
                </div>

                <div class="communications-pagination-right">
                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-action="previous">
                        Previous
                    </button>

                    <span
                        class="communications-pagination-label"
                        data-page-label>
                        Page 1 of 1
                    </span>

                    <button
                        type="button"
                        class="btn btn-outline btn-sm"
                        data-action="next">
                        Next
                    </button>
                </div>
            `;

            container.insertAdjacentElement(
                'beforebegin',
                controls
            );

            controls
                .querySelector('select')
                .addEventListener(
                    'change',
                    event => {
                        const value =
                            Number(
                                event.target.value
                            );

                        if (
                            ![
                                10,
                                25,
                                50
                            ].includes(value)
                        ) {
                            return;
                        }

                        pageState[key].size =
                            value;

                        pageState[key].page =
                            1;

                        renderPagination(key);
                    }
                );

            controls
                .querySelector(
                    '[data-action="previous"]'
                )
                .addEventListener(
                    'click',
                    () => {
                        pageState[key].page =
                            Math.max(
                                1,
                                pageState[key].page - 1
                            );

                        renderPagination(key);
                    }
                );

            controls
                .querySelector(
                    '[data-action="next"]'
                )
                .addEventListener(
                    'click',
                    () => {
                        pageState[key].page += 1;

                        renderPagination(key);
                    }
                );
        }

        if (!listObservers.has(container)) {
            const listObserver =
                new MutationObserver(
                    mutations => {
                        if (
                            mutations.some(
                                mutation =>
                                    mutation.type ===
                                        'childList' &&
                                    mutation.target ===
                                        container
                            )
                        ) {
                            pageState[key].page =
                                1;

                            requestAnimationFrame(
                                () =>
                                    renderPagination(
                                        key
                                    )
                            );
                        }
                    }
                );

            listObserver.observe(
                container,
                {
                    childList:true
                }
            );

            listObservers.set(
                container,
                listObserver
            );
        }

        renderPagination(key);
    }

    function apply() {
        const current = cards();

        if (
            !current.section ||
            !current.broadcast ||
            !current.history ||
            !current.direct ||
            !current.member
        ) {
            return false;
        }

        selectTab(
            byId('communicationsUxPrimary'),
            state.mode
        );

        selectTab(
            byId('communicationsUxReceiveTabs'),
            state.receive
        );

        selectTab(
            byId('communicationsUxSendTabs'),
            state.send
        );

        show(
            byId('communicationsUxReceiveTabs'),
            state.mode === 'receive'
        );

        show(
            byId('communicationsUxSendTabs'),
            state.mode === 'send'
        );

        show(
            current.direct,
            state.mode === 'receive' &&
            state.receive === 'direct'
        );

        show(
            current.history,
            state.mode === 'receive' &&
            state.receive === 'history'
        );

        show(
            current.broadcast,
            state.mode === 'send' &&
            state.send === 'broadcast'
        );

        show(
            current.member,
            state.mode === 'send' &&
            state.send === 'member'
        );

        if (
            state.mode === 'receive' &&
            state.receive === 'history' &&
            root.V4Communications &&
            typeof root.V4Communications
                .loadHistory === 'function'
        ) {
            void root.V4Communications
                .loadHistory();
        }

        renderPagination('direct');
        renderPagination('history');

        return true;
    }

    function ensureUi() {
        scheduled = false;

        installStyles();
        relabelNavigation();

        const current = cards();

        if (
            !current.section ||
            !current.broadcast ||
            !current.history ||
            !current.direct ||
            !current.member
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
                'card';

            controls.innerHTML = `
                <div
                    id="communicationsUxPrimary"
                    class="portal-ux-segmented portal-ux-primary-tabs">
                </div>

                <div
                    id="communicationsUxReceiveTabs"
                    class="portal-ux-segmented">
                </div>

                <div
                    id="communicationsUxSendTabs"
                    class="portal-ux-segmented">
                </div>
            `;

            current.section
                .insertAdjacentElement(
                    'beforebegin',
                    controls
                );

            byId('communicationsUxPrimary')
                .append(
                    makeTab(
                        '📥 Receive',
                        'receive',
                        () => {
                            state.mode =
                                'receive';

                            apply();
                        }
                    ),

                    makeTab(
                        '📤 Send',
                        'send',
                        () => {
                            state.mode =
                                'send';

                            apply();
                        }
                    )
                );

            byId('communicationsUxReceiveTabs')
                .append(
                    makeTab(
                        '💬 Direct Conversations',
                        'direct',
                        () => {
                            state.receive =
                                'direct';

                            apply();
                        }
                    ),

                    makeTab(
                        '📢 Broadcast History',
                        'history',
                        () => {
                            state.receive =
                                'history';

                            apply();
                        }
                    )
                );

            byId('communicationsUxSendTabs')
                .append(
                    makeTab(
                        '📣 Broadcast Engine',
                        'broadcast',
                        () => {
                            state.send =
                                'broadcast';

                            apply();
                        }
                    ),

                    makeTab(
                        '👤 Direct Member Message',
                        'member',
                        () => {
                            state.send =
                                'member';

                            apply();
                        }
                    )
                );
        }

        ensurePagination(
            byId('directConversationsList'),
            'direct',
            'Direct conversations'
        );

        ensurePagination(
            byId('broadcastHistoryContainer'),
            'history',
            'Broadcast history'
        );

        return apply();
    }

    function schedule() {
        if (scheduled) return;

        scheduled = true;

        requestAnimationFrame(
            ensureUi
        );
    }

    function installObserver() {
        const tab =
            byId('communicationsAdminTab');

        if (
            !tab ||
            observer ||
            typeof MutationObserver !==
                'function'
        ) {
            return;
        }

        observer =
            new MutationObserver(schedule);

        observer.observe(
            tab,
            {
                childList:true,
                subtree:true
            }
        );
    }

    const previousSwitchTab =
        root.switchTab;

    if (
        typeof previousSwitchTab ===
        'function' &&
        !previousSwitchTab
            .__communicationsUxWrapped
    ) {
        const wrapped =
            function(
                tabId,
                ...args
            ) {
                const result =
                    previousSwitchTab.call(
                        this,
                        tabId,
                        ...args
                    );

                if (
                    tabId ===
                    'communicationsAdminTab'
                ) {
                    schedule();
                }

                return result;
            };

        wrapped.__communicationsUxWrapped =
            true;

        root.switchTab =
            wrapped;
    }

    function init() {
        ensureUi();
        installObserver();
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            init
        );
    } else {
        init();
    }

    root.CommunicationsInboxUx =
        Object.freeze({
            refresh:schedule
        });

})(window);
