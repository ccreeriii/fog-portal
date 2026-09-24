(function installGroupsCampfireRefinement(root) {
    'use strict';

    const document = root.document;

    if (
        !document ||
        root.__groupsCampfireRefinementInstalled
    ) {
        return;
    }

    root.__groupsCampfireRefinementInstalled = true;

    const CHAT_REACTIONS = [
        '\u2764\uFE0F',
        '\u{1F44D}',
        '\u{1F602}',
        '\u{1F64F}',
        '\u{1F525}'
    ];

    const previousRefreshReactionBadgeUI =
        root.refreshReactionBadgeUI;

    const previousSubmitReactionMaster =
        root.submitReactionMaster;


    function currentMemberId() {
        const id = Number(
            root.currentMember &&
            root.currentMember.id
        );

        return (
            Number.isSafeInteger(id) &&
            id > 0
        )
            ? id
            : null;
    }


    function currentGroupId() {
        const id = Number(
            root.currentDashboardGroupId
        );

        return (
            Number.isSafeInteger(id) &&
            id > 0
        )
            ? id
            : null;
    }


    function parseReactions(value) {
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
            const parsed = JSON.parse(value);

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


    function reactionCount(value) {
        if (Array.isArray(value)) {
            return value.length;
        }

        const number = Number(value);

        return (
            Number.isFinite(number) &&
            number > 0
        )
            ? Math.floor(number)
            : 0;
    }


    function reactionSummaryData(reactions) {
        const entries = [];

        Object.keys(reactions || {}).forEach(
            emoji => {
                const count =
                    reactionCount(
                        reactions[emoji]
                    );

                if (count > 0) {
                    entries.push({
                        emoji,
                        count
                    });
                }
            }
        );

        return entries;
    }


    function safeImageSource(value) {
        const source =
            String(value || '').trim();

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


    function formatMessageTime(value) {
        const text =
            String(value || '').trim();

        const match =
            text.match(
                /(?:^|\s)(\d{1,2}:\d{2})(?::\d{2})?(?:\s|$)/
            );

        if (match) {
            return match[1];
        }

        return text;
    }


    function createFallbackAvatar(name) {
        const fallback =
            document.createElement('div');

        fallback.className =
            'fog-chat-avatar fog-chat-avatar--fallback';

        fallback.textContent =
            String(name || 'M')
                .trim()
                .charAt(0)
                .toUpperCase() || 'M';

        return fallback;
    }


    function createAvatar(message) {
        const name =
            String(
                message.name ||
                'Member'
            );

        const source =
            safeImageSource(
                message.profile_picture
            );

        if (!source) {
            return createFallbackAvatar(name);
        }

        const image =
            document.createElement('img');

        image.className =
            'fog-chat-avatar';

        image.alt = '';
        image.loading = 'lazy';
        image.src = source;

        image.addEventListener(
            'error',
            () => {
                image.replaceWith(
                    createFallbackAvatar(
                        name
                    )
                );
            },
            { once: true }
        );

        return image;
    }


    function appendSafeMessageContent(
        container,
        rawMessage
    ) {
        const message =
            String(rawMessage || '');

        const youtubePattern =
            /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[^\s]*)?/g;

        let cursor = 0;
        let match;

        while (
            (
                match =
                    youtubePattern.exec(
                        message
                    )
            ) !== null
        ) {
            if (match.index > cursor) {
                container.appendChild(
                    document.createTextNode(
                        message.slice(
                            cursor,
                            match.index
                        )
                    )
                );
            }

            const videoId =
                match[1];

            const frameWrap =
                document.createElement('div');

            frameWrap.className =
                'fog-chat-youtube';

            const iframe =
                document.createElement('iframe');

            iframe.src =
                'https://www.youtube.com/embed/' +
                encodeURIComponent(videoId);

            iframe.title =
                'YouTube video';

            iframe.loading = 'lazy';

            iframe.setAttribute(
                'allow',
                'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'
            );

            iframe.setAttribute(
                'allowfullscreen',
                ''
            );

            frameWrap.appendChild(
                iframe
            );

            container.appendChild(
                frameWrap
            );

            cursor =
                youtubePattern.lastIndex;
        }

        if (cursor < message.length) {
            container.appendChild(
                document.createTextNode(
                    message.slice(cursor)
                )
            );
        }
    }


    function updateReactionSummaryNode(
        element,
        reactions
    ) {
        if (!element) {
            return;
        }

        const entries =
            reactionSummaryData(
                reactions
            );

        const total =
            entries.reduce(
                (sum, entry) =>
                    sum + entry.count,
                0
            );

        if (total <= 0) {
            element.textContent = '';
            element.style.display =
                'none';
            return;
        }

        element.textContent =
            entries
                .slice(0, 3)
                .map(entry =>
                    entry.emoji
                )
                .join('') +
            ' ' +
            total;

        element.style.display =
            'inline-flex';
    }


    function createReactionUI(
        messageId,
        reactions,
        interactive
    ) {
        const area =
            document.createElement('div');

        area.className =
            'fog-chat-reaction-area';

        const summary =
            document.createElement('button');

        summary.type = 'button';

        summary.id =
            `react_summary_chat_${messageId}`;

        summary.className =
            'fog-chat-reaction-summary';

        summary.disabled =
            !interactive;

        updateReactionSummaryNode(
            summary,
            reactions
        );

        area.appendChild(summary);

        if (!interactive) {
            return area;
        }

        const reactButton =
            document.createElement('button');

        reactButton.type = 'button';

        reactButton.className =
            'fog-chat-react-button';

        reactButton.textContent =
            'React';

        reactButton.setAttribute(
            'aria-expanded',
            'false'
        );

        const picker =
            document.createElement('div');

        picker.id =
            `picker_chat_${messageId}`;

        picker.className =
            'fog-chat-reaction-picker';

        picker.hidden = true;

        CHAT_REACTIONS.forEach(
            emoji => {
                const button =
                    document.createElement('button');

                button.type = 'button';

                button.className =
                    'fog-chat-reaction-choice';

                button.textContent =
                    emoji;

                button.setAttribute(
                    'aria-label',
                    `React ${emoji}`
                );

                button.addEventListener(
                    'click',
                    event => {
                        event.preventDefault();
                        event.stopPropagation();

                        picker.hidden =
                            true;

                        reactButton.setAttribute(
                            'aria-expanded',
                            'false'
                        );

                        void root.submitReactionMaster(
                            'chat',
                            messageId,
                            emoji
                        );
                    }
                );

                picker.appendChild(
                    button
                );
            }
        );

        reactButton.addEventListener(
            'click',
            event => {
                event.preventDefault();
                event.stopPropagation();

                const opening =
                    picker.hidden;

                document
                    .querySelectorAll(
                        '.fog-chat-reaction-picker'
                    )
                    .forEach(other => {
                        if (
                            other !== picker
                        ) {
                            other.hidden =
                                true;
                        }
                    });

                picker.hidden =
                    !opening;

                reactButton.setAttribute(
                    'aria-expanded',
                    opening
                        ? 'true'
                        : 'false'
                );
            }
        );

        area.appendChild(
            reactButton
        );

        area.appendChild(
            picker
        );

        return area;
    }


    async function readJsonResponse(
        response
    ) {
        try {
            return await response.json();
        } catch (error) {
            return {};
        }
    }


    async function editOwnMessage(
        message
    ) {
        const groupId =
            currentGroupId();

        const messageId =
            Number(message.id);

        if (
            !groupId ||
            !Number.isSafeInteger(
                messageId
            ) ||
            messageId <= 0
        ) {
            return;
        }

        const currentText =
            String(
                message.message || ''
            );

        const edited =
            root.prompt(
                'Edit your message:',
                currentText
            );

        if (edited === null) {
            return;
        }

        const nextMessage =
            edited.trim();

        if (!nextMessage) {
            root.alert(
                'Message cannot be empty.'
            );
            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${groupId}/chat/${messageId}`,
                    {
                        method: 'PATCH',
                        headers: {
                            'Content-Type':
                                'application/json',
                            Accept:
                                'application/json'
                        },
                        body: JSON.stringify({
                            message:
                                nextMessage
                        })
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to edit message.'
                );
            }

            await root.loadGroupChatMaster(
                true
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to edit message.'
            );
        }
    }


    async function deleteOwnMessage(
        message
    ) {
        const groupId =
            currentGroupId();

        const messageId =
            Number(message.id);

        if (
            !groupId ||
            !Number.isSafeInteger(
                messageId
            ) ||
            messageId <= 0
        ) {
            return;
        }

        if (
            !root.confirm(
                'Delete this message? It will appear as “Message deleted.”'
            )
        ) {
            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${groupId}/chat/${messageId}`,
                    {
                        method:
                            'DELETE',
                        headers: {
                            Accept:
                                'application/json'
                        }
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to delete message.'
                );
            }

            await root.loadGroupChatMaster(
                true
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to delete message.'
            );
        }
    }


    function renderMessage(
        message
    ) {
        const memberId =
            currentMemberId();

        const authorId =
            Number(
                message &&
                message.youth_id
            );

        const messageId =
            Number(
                message &&
                message.id
            );

        const isMe =
            memberId !== null &&
            Number.isSafeInteger(
                authorId
            ) &&
            authorId === memberId;

        const isDeleted =
            Boolean(
                message &&
                message.deleted_at
            ) ||
            Number(
                message &&
                message.is_deleted
            ) === 1;

        const row =
            document.createElement('div');

        row.className =
            'fog-chat-row ' +
            (
                isMe
                    ? 'fog-chat-row--mine'
                    : 'fog-chat-row--other'
            );

        if (!isMe) {
            const author =
                document.createElement('div');

            author.className =
                'fog-chat-author';

            author.appendChild(
                createAvatar(
                    message || {}
                )
            );

            const name =
                document.createElement('span');

            name.textContent =
                String(
                    (
                        message &&
                        message.name
                    ) ||
                    'Member'
                );

            author.appendChild(
                name
            );

            row.appendChild(
                author
            );
        }

        const bubble =
            document.createElement('div');

        bubble.className =
            'fog-chat-bubble ' +
            (
                isMe
                    ? 'fog-chat-bubble--mine'
                    : 'fog-chat-bubble--other'
            ) +
            (
                isDeleted
                    ? ' fog-chat-bubble--deleted'
                    : ''
            );

        const content =
            document.createElement('div');

        content.className =
            'fog-chat-message';

        if (isDeleted) {
            content.textContent =
                'Message deleted.';
        } else {
            appendSafeMessageContent(
                content,
                message &&
                    message.message
            );
        }

        bubble.appendChild(
            content
        );

        const reactions =
            parseReactions(
                message &&
                message.reactions
            );

        if (
            Number.isSafeInteger(
                messageId
            ) &&
            messageId > 0
        ) {
            if (
                !root.chatReactionsMap ||
                typeof root.chatReactionsMap !==
                    'object'
            ) {
                root.chatReactionsMap =
                    {};
            }

            root.chatReactionsMap[
                messageId
            ] = reactions;

            const hasReactions =
                reactionSummaryData(
                    reactions
                ).length > 0;

            if (
                !isDeleted ||
                hasReactions
            ) {
                bubble.appendChild(
                    createReactionUI(
                        messageId,
                        reactions,
                        !isDeleted
                    )
                );
            }
        }

        if (
            isMe &&
            !isDeleted &&
            Number.isSafeInteger(
                messageId
            ) &&
            messageId > 0
        ) {
            const actions =
                document.createElement('div');

            actions.className =
                'fog-chat-message-actions';

            const edit =
                document.createElement('button');

            edit.type = 'button';

            edit.className =
                'fog-chat-action';

            edit.textContent =
                'Edit';

            edit.addEventListener(
                'click',
                () => {
                    void editOwnMessage(
                        message
                    );
                }
            );

            const remove =
                document.createElement('button');

            remove.type = 'button';

            remove.className =
                'fog-chat-action fog-chat-action--danger';

            remove.textContent =
                'Delete';

            remove.addEventListener(
                'click',
                () => {
                    void deleteOwnMessage(
                        message
                    );
                }
            );

            actions.append(
                edit,
                remove
            );

            bubble.appendChild(
                actions
            );
        }

        row.appendChild(
            bubble
        );

        const metadata =
            document.createElement('small');

        metadata.className =
            'fog-chat-meta';

        const parts = [];

        const time =
            formatMessageTime(
                message &&
                message.created_at
            );

        if (time) {
            parts.push(time);
        }

        if (
            !isDeleted &&
            message &&
            message.updated_at
        ) {
            parts.push('Edited');
        }

        metadata.textContent =
            parts.join(' · ');

        row.appendChild(
            metadata
        );

        return row;
    }


    root.refreshReactionBadgeUI =
        function refreshGroupReactionBadge(
            type,
            id,
            reactions
        ) {
            if (type !== 'chat') {
                if (
                    typeof previousRefreshReactionBadgeUI ===
                    'function'
                ) {
                    return previousRefreshReactionBadgeUI.apply(
                        this,
                        arguments
                    );
                }

                return;
            }

            if (
                !root.chatReactionsMap ||
                typeof root.chatReactionsMap !==
                    'object'
            ) {
                root.chatReactionsMap =
                    {};
            }

            root.chatReactionsMap[id] =
                reactions || {};

            updateReactionSummaryNode(
                document.getElementById(
                    `react_summary_chat_${id}`
                ),
                reactions || {}
            );
        };


    root.submitReactionMaster =
        async function submitGroupReaction(
            type,
            id,
            emoji
        ) {
            if (type !== 'chat') {
                if (
                    typeof previousSubmitReactionMaster ===
                    'function'
                ) {
                    return previousSubmitReactionMaster.apply(
                        this,
                        arguments
                    );
                }

                return;
            }

            if (!currentMemberId()) {
                root.alert(
                    'Please log in to react.'
                );
                return;
            }

            try {
                const response =
                    await root.fetch(
                        '/api/small-groups/react-v2',
                        {
                            method:
                                'POST',
                            headers: {
                                'Content-Type':
                                    'application/json',
                                Accept:
                                    'application/json'
                            },
                            body:
                                JSON.stringify({
                                    type:
                                        'chat',
                                    id,
                                    emoji
                                })
                        }
                    );

                const data =
                    await readJsonResponse(
                        response
                    );

                if (
                    !response.ok ||
                    !data.success
                ) {
                    throw new Error(
                        data.error ||
                        'Unable to update reaction.'
                    );
                }

                root.refreshReactionBadgeUI(
                    'chat',
                    id,
                    data.reactions || {}
                );
            } catch (error) {
                await root.loadGroupChatMaster(
                    true
                );

                root.alert(
                    error.message ||
                    'Unable to update reaction.'
                );
            }
        };


    root.loadGroupChatMaster =
        async function loadSafeGroupChat(
            preserveScroll = false
        ) {
            const groupId =
                currentGroupId();

            if (!groupId) {
                return;
            }

            const container =
                document.getElementById(
                    'groupChatMessages'
                );

            if (!container) {
                return;
            }

            const wasAtBottom =
                (
                    container.scrollHeight -
                    container.clientHeight
                ) <=
                (
                    container.scrollTop +
                    50
                );

            try {
                const response =
                    await root.fetch(
                        `/api/small-groups/${groupId}/chat?last_id=0`,
                        {
                            headers: {
                                Accept:
                                    'application/json'
                            }
                        }
                    );

                if (!response.ok) {
                    throw new Error(
                        'Unable to load Campfire chat.'
                    );
                }

                const messages =
                    await response.json();

                if (!Array.isArray(messages)) {
                    throw new Error(
                        'Invalid Campfire chat response.'
                    );
                }

                container.replaceChildren();

                if (
                    messages.length === 0
                ) {
                    const empty =
                        document.createElement('p');

                    empty.className =
                        'fog-chat-empty';

                    empty.textContent =
                        'Welcome to your group’s private campfire. 🔥';

                    container.appendChild(
                        empty
                    );

                    return;
                }

                messages.forEach(
                    message => {
                        container.appendChild(
                            renderMessage(
                                message || {}
                            )
                        );
                    }
                );

                if (
                    !preserveScroll ||
                    wasAtBottom
                ) {
                    container.scrollTop =
                        container.scrollHeight;
                }
            } catch (error) {
                container.replaceChildren();

                const failure =
                    document.createElement('p');

                failure.className =
                    'fog-chat-error';

                failure.textContent =
                    error.message ||
                    'Unable to load Campfire chat.';

                container.appendChild(
                    failure
                );

                console.error(
                    'Campfire chat load failed',
                    error
                );
            }
        };


    root.loadGroupChat =
        root.loadGroupChatMaster;


    root.sendGroupMessage =
        async function sendSafeGroupMessage(
            event
        ) {
            if (
                event &&
                typeof event.preventDefault ===
                    'function'
            ) {
                event.preventDefault();
            }

            const groupId =
                currentGroupId();

            const memberId =
                currentMemberId();

            const input =
                document.getElementById(
                    'groupChatInput'
                );

            const message =
                input
                    ? input.value.trim()
                    : '';

            if (
                !groupId ||
                !memberId ||
                !input ||
                !message
            ) {
                return;
            }

            try {
                const response =
                    await root.fetch(
                        `/api/small-groups/${groupId}/chat`,
                        {
                            method:
                                'POST',
                            headers: {
                                'Content-Type':
                                    'application/json',
                                Accept:
                                    'application/json'
                            },
                            body:
                                JSON.stringify({
                                    message
                                })
                        }
                    );

                const data =
                    await readJsonResponse(
                        response
                    );

                if (
                    !response.ok ||
                    !data.success
                ) {
                    throw new Error(
                        data.error ||
                        'Unable to send message.'
                    );
                }

                input.value = '';

                await root.loadGroupChatMaster(
                    false
                );
            } catch (error) {
                root.alert(
                    error.message ||
                    'Unable to send message.'
                );
            }
        };


    function installStyles() {
        if (
            document.getElementById(
                'fogGroupsCampfireRefinementStyles'
            )
        ) {
            return;
        }

        const style =
            document.createElement('style');

        style.id =
            'fogGroupsCampfireRefinementStyles';

        style.textContent = `
            .fog-chat-row {
                display: flex;
                flex-direction: column;
                width: 100%;
                margin-bottom: 18px;
            }

            .fog-chat-row--mine {
                align-items: flex-end;
            }

            .fog-chat-row--other {
                align-items: flex-start;
            }

            .fog-chat-author {
                display: flex;
                align-items: center;
                gap: 8px;
                margin-bottom: 6px;
                color: var(--text-muted);
                font-size: 0.8rem;
                font-weight: 700;
            }

            .fog-chat-avatar {
                width: 28px;
                height: 28px;
                flex: 0 0 28px;
                border-radius: 50%;
                object-fit: cover;
            }

            .fog-chat-avatar--fallback {
                display: flex;
                align-items: center;
                justify-content: center;
                background: #CBD5E1;
                color: #FFFFFF;
                font-size: 0.75rem;
                font-weight: 800;
            }

            .fog-chat-bubble {
                position: relative;
                width: auto;
                max-width: 85%;
                padding: 12px 14px;
                border-radius: 14px;
                box-shadow: 0 2px 5px rgba(15, 23, 42, 0.06);
            }

            .fog-chat-bubble--mine {
                background: #FFFFFF;
                color: var(--text-main);
                border: 1px solid rgba(255, 107, 0, 0.34);
                border-right: 4px solid var(--primary, #FF6B00);
                border-radius: 14px 14px 3px 14px;
            }

            .fog-chat-bubble--other {
                background: #F1F5F9;
                color: var(--text-main);
                border: 1px solid #E2E8F0;
                border-radius: 14px 14px 14px 3px;
            }

            .fog-chat-bubble--deleted {
                background: #F8FAFC;
                border-color: #CBD5E1;
                color: var(--text-muted);
            }

            .fog-chat-message {
                min-width: 0;
                overflow-wrap: anywhere;
                white-space: pre-wrap;
                font-size: 0.95rem;
                line-height: 1.48;
            }

            .fog-chat-bubble--deleted .fog-chat-message {
                font-style: italic;
            }

            .fog-chat-meta {
                margin-top: 5px;
                color: var(--text-muted);
                font-size: 0.66rem;
            }

            .fog-chat-message-actions {
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                margin-top: 9px;
                padding-top: 7px;
                border-top: 1px solid rgba(148, 163, 184, 0.22);
            }

            .fog-chat-action,
            .fog-chat-react-button,
            .fog-chat-reaction-summary {
                appearance: none;
                border: 0;
                background: transparent;
                color: var(--text-muted);
                font: inherit;
                cursor: pointer;
            }

            .fog-chat-action {
                padding: 2px 0;
                font-size: 0.72rem;
                font-weight: 700;
            }

            .fog-chat-action:hover,
            .fog-chat-action:focus-visible {
                color: var(--primary, #FF6B00);
            }

            .fog-chat-action--danger:hover,
            .fog-chat-action--danger:focus-visible {
                color: #DC2626;
            }

            .fog-chat-reaction-area {
                position: relative;
                display: flex;
                align-items: center;
                gap: 8px;
                min-height: 22px;
                margin-top: 8px;
            }

            .fog-chat-reaction-summary {
                display: none;
                align-items: center;
                padding: 2px 7px;
                border: 1px solid #E2E8F0;
                border-radius: 999px;
                background: #FFFFFF;
                color: #475569;
                font-size: 0.72rem;
            }

            .fog-chat-reaction-summary:disabled {
                cursor: default;
                opacity: 1;
            }

            .fog-chat-react-button {
                padding: 2px 5px;
                font-size: 0.72rem;
                font-weight: 700;
            }

            .fog-chat-react-button:hover,
            .fog-chat-react-button:focus-visible {
                color: var(--primary, #FF6B00);
            }

            .fog-chat-reaction-picker {
                position: absolute;
                z-index: 100;
                bottom: calc(100% + 5px);
                right: 0;
                display: flex;
                gap: 5px;
                padding: 7px 9px;
                border: 1px solid #E2E8F0;
                border-radius: 999px;
                background: #FFFFFF;
                box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16);
                white-space: nowrap;
            }

            .fog-chat-reaction-picker[hidden] {
                display: none !important;
            }

            .fog-chat-reaction-choice {
                appearance: none;
                border: 0;
                padding: 2px;
                background: transparent;
                cursor: pointer;
                font-size: 1.28rem;
                line-height: 1;
            }

            .fog-chat-reaction-choice:hover,
            .fog-chat-reaction-choice:focus-visible {
                transform: scale(1.15);
            }

            .fog-chat-youtube {
                position: relative;
                width: 100%;
                min-width: 200px;
                height: 0;
                margin-top: 9px;
                padding-bottom: 56.25%;
                overflow: hidden;
                border-radius: 9px;
                background: #0F172A;
            }

            .fog-chat-youtube iframe {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                border: 0;
            }

            .fog-chat-empty,
            .fog-chat-error {
                margin-top: 20px;
                text-align: center;
                font-size: 0.85rem;
            }

            .fog-chat-empty {
                color: var(--text-muted);
            }

            .fog-chat-error {
                color: #DC2626;
            }

            @media (max-width: 600px) {
                .fog-chat-bubble {
                    max-width: 90%;
                }

                .fog-chat-youtube {
                    min-width: 180px;
                }
            }
        `;

        document.head.appendChild(
            style
        );
    }



    // ========================================================
    // GROUP OWNER / ADMIN / MEMBER MANAGEMENT
    // ========================================================

    let groupManagementState = {
        groupId: null,
        members: [],
        currentRole: 'Member',
        ownerId: null,
        adminCount: 0,
        groupType: null,
        gamesEnabled: 0
    };


    function positiveCanonicalId(value) {
        const id = Number(value);

        return (
            Number.isSafeInteger(id) &&
            id > 0
        )
            ? id
            : null;
    }


    function hasPortalPermission(permission) {
        try {
            return (
                typeof root.hasPerm ===
                    'function' &&
                root.hasPerm(permission)
            );
        } catch (error) {
            return false;
        }
    }


    function platformCan(actionPermission) {
        return (
            hasPortalPermission(
                'access_discipleship'
            ) &&
            hasPortalPermission(
                actionPermission
            )
        );
    }


    function normalizeGroupRole(member) {
        const explicit =
            String(
                (
                    member &&
                    member.group_role
                ) ||
                ''
            ).trim();

        if (
            explicit === 'Owner' ||
            explicit === 'Admin' ||
            explicit === 'Member'
        ) {
            return explicit;
        }

        const memberId =
            positiveCanonicalId(
                member &&
                member.id
            );

        const leaderId =
            positiveCanonicalId(
                member &&
                member.leader_id
            );

        if (
            memberId &&
            leaderId &&
            memberId === leaderId
        ) {
            return 'Owner';
        }

        if (
            String(
                (
                    member &&
                    member.role
                ) ||
                ''
            ) === 'Admin'
        ) {
            return 'Admin';
        }

        return 'Member';
    }


    function currentGroupCapabilities(state) {
        const role =
            state.currentRole ||
            'Member';

        const isOwner =
            role === 'Owner';

        const isGroupAdmin =
            role === 'Admin';

        const platformInvite =
            platformCan(
                'add_entries'
            );

        const platformDelete =
            platformCan(
                'delete_entries'
            );

        const platformEdit =
            platformCan(
                'edit_entries'
            );

        return {
            isOwner,
            isGroupAdmin,
            platformInvite,
            platformDelete,
            platformEdit,

            canInvite:
                isOwner ||
                isGroupAdmin ||
                platformInvite,

            canProcessPending:
                isOwner ||
                isGroupAdmin ||
                platformDelete,

            canRemoveRegular:
                isOwner ||
                isGroupAdmin ||
                platformDelete,

            canRemoveAdmin:
                isOwner ||
                platformDelete,

            canChangeRoles:
                isOwner ||
                platformEdit,

            canManagePrivacy:
                isOwner ||
                platformEdit,

            canManageGames:
                isOwner ||
                isGroupAdmin ||
                platformEdit,

            canOpenAdminTab:
                isOwner ||
                isGroupAdmin ||
                platformInvite ||
                platformDelete ||
                platformEdit
        };
    }


    async function fetchGroupRoster(groupId) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId
            );

        if (!canonicalGroupId) {
            throw new Error(
                'Invalid group.'
            );
        }

        const response =
            await root.fetch(
                `/api/small-groups/${canonicalGroupId}/roster-status`,
                {
                    headers: {
                        Accept:
                            'application/json'
                    }
                }
            );

        const data =
            await readJsonResponse(
                response
            );

        if (
            !response.ok ||
            !Array.isArray(data)
        ) {
            throw new Error(
                (
                    data &&
                    data.error
                ) ||
                'Unable to load group members.'
            );
        }

        return data.map(
            member => ({
                ...member,
                group_role:
                    normalizeGroupRole(
                        member
                    )
            })
        );
    }


    function deriveGroupManagementState(
        groupId,
        members
    ) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId
            );

        const actorId =
            currentMemberId();

        const current =
            actorId
                ? members.find(
                    member =>
                        positiveCanonicalId(
                            member.id
                        ) === actorId
                )
                : null;

        const owner =
            members.find(
                member =>
                    member.group_role ===
                    'Owner'
            );

        const fallbackOwnerId =
            positiveCanonicalId(
                root
                    .__fogCurrentGroupLeaderId
            );

        const ownerId =
            owner
                ? positiveCanonicalId(
                    owner.id
                )
                : fallbackOwnerId;

        const adminCount =
            members.filter(
                member =>
                    member.status ===
                        'Approved' &&
                    member.group_role ===
                        'Admin'
            ).length;

        const groupRecord =
            root.V2Discipleship &&
            Array.isArray(
                root.V2Discipleship
                    .groupsData
            )
                ? root.V2Discipleship
                    .groupsData
                    .find(
                        group =>
                            positiveCanonicalId(
                                group.id
                            ) === canonicalGroupId
                    )
                : null;

        groupManagementState = {
            groupId:
                canonicalGroupId,
            members,
            currentRole:
                current &&
                current.status ===
                    'Approved'
                    ? current.group_role
                    : 'Member',
            ownerId,
            adminCount,
            groupType:
                groupRecord
                    ? groupRecord
                        .group_type ===
                            'campfire'
                        ? 'campfire'
                        : 'fire_circle'
                    : null,
            gamesEnabled:
                Number(
                    groupRecord &&
                    groupRecord.games_enabled
                ) === 1
                    ? 1
                    : 0
        };

        return groupManagementState;
    }


    function ensureLeadershipSummaryNode() {
        const membersList =
            document.getElementById(
                'dashMembersList'
            );

        if (!membersList) {
            return null;
        }

        let summary =
            document.getElementById(
                'fogGroupLeadershipSummary'
            );

        if (!summary) {
            summary =
                document.createElement(
                    'div'
                );

            summary.id =
                'fogGroupLeadershipSummary';

            summary.className =
                'fog-group-leadership-summary';

            membersList.parentNode
                .insertBefore(
                    summary,
                    membersList
                );
        }

        return summary;
    }


    function renderLeadershipSummary(state) {
        const summary =
            ensureLeadershipSummaryNode();

        if (!summary) {
            return;
        }

        summary.replaceChildren();

        const title =
            document.createElement(
                'strong'
            );

        title.className =
            'fog-group-leadership-title';

        title.textContent =
            `Leadership: ${state.ownerId ? 1 : 0} Owner + ${state.adminCount}/4 additional Admins`;

        summary.appendChild(
            title
        );

        const note =
            document.createElement(
                'span'
            );

        note.className =
            'fog-group-leadership-note';

        if (!state.ownerId) {
            note.textContent =
                'This legacy group has no Owner. Assign an Owner before editing the group.';

            note.classList.add(
                'fog-group-leadership-note--warning'
            );
        } else if (
            state.adminCount >= 4
        ) {
            note.textContent =
                'Additional Admin limit reached.';
        } else {
            note.textContent =
                'Owner plus up to four additional Admins.';
        }

        summary.appendChild(
            note
        );
    }


    function createRoleBadge(role) {
        const badge =
            document.createElement(
                'span'
            );

        badge.className =
            'fog-group-role-badge ' +
            (
                role === 'Owner'
                    ? 'fog-group-role-badge--owner'
                    : role === 'Admin'
                        ? 'fog-group-role-badge--admin'
                        : 'fog-group-role-badge--member'
            );

        badge.textContent =
            role;

        return badge;
    }


    function createStatusBadge(status) {
        const badge =
            document.createElement(
                'span'
            );

        badge.className =
            'fog-group-status-badge';

        badge.textContent =
            status;

        if (
            status === 'Pending'
        ) {
            badge.classList.add(
                'fog-group-status-badge--pending'
            );
        }

        return badge;
    }


    function isActiveTodayManila(lastActive) {
        if (!lastActive) {
            return false;
        }

        const parsed =
            new Date(lastActive);

        if (
            Number.isNaN(
                parsed.getTime()
            )
        ) {
            return false;
        }

        const options = {
            timeZone:
                'Asia/Manila',
            year:
                'numeric',
            month:
                '2-digit',
            day:
                '2-digit'
        };

        return (
            parsed.toLocaleDateString(
                'en-CA',
                options
            ) ===
            new Date()
                .toLocaleDateString(
                    'en-CA',
                    options
                )
        );
    }


    function createManagementButton(
        label,
        className,
        handler
    ) {
        const button =
            document.createElement(
                'button'
            );

        button.type =
            'button';

        button.className =
            `fog-group-manage-button ${className || ''}`;

        button.textContent =
            label;

        button.addEventListener(
            'click',
            event => {
                event.preventDefault();
                event.stopPropagation();

                void handler();
            }
        );

        return button;
    }


    async function refreshAfterMembershipMutation(
        groupId
    ) {
        await refreshGroupManagementUI(
            groupId,
            {
                renderMembers: true,
                renderPending: true
            }
        );

        if (
            root.V2Discipleship &&
            typeof root
                .V2Discipleship
                .loadSmallGroups ===
                'function'
        ) {
            try {
                await root
                    .V2Discipleship
                    .loadSmallGroups();
            } catch (error) {
                console.warn(
                    'Unable to refresh group catalogue',
                    error
                );
            }
        }
    }


    async function changeGroupMemberRole(
        groupId,
        member,
        role
    ) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId
            );

        const youthId =
            positiveCanonicalId(
                member &&
                member.id
            );

        if (
            !canonicalGroupId ||
            !youthId
        ) {
            return;
        }

        const action =
            role === 'Admin'
                ? 'make this member an additional Admin'
                : 'remove this additional Admin role';

        if (
            !root.confirm(
                `Are you sure you want to ${action}?`
            )
        ) {
            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${canonicalGroupId}/members/${youthId}/role`,
                    {
                        method:
                            'PATCH',
                        headers: {
                            'Content-Type':
                                'application/json',
                            Accept:
                                'application/json'
                        },
                        body:
                            JSON.stringify({
                                role
                            })
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to update group role.'
                );
            }

            await refreshAfterMembershipMutation(
                canonicalGroupId
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to update group role.'
            );
        }
    }


    async function removeGroupMember(
        groupId,
        member
    ) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId
            );

        const youthId =
            positiveCanonicalId(
                member &&
                member.id
            );

        if (
            !canonicalGroupId ||
            !youthId
        ) {
            return;
        }

        const name =
            String(
                (
                    member &&
                    member.name
                ) ||
                'this member'
            );

        if (
            !root.confirm(
                `Remove ${name} from this group? Their historical group content will remain.`
            )
        ) {
            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${canonicalGroupId}/members/${youthId}`,
                    {
                        method:
                            'DELETE',
                        headers: {
                            Accept:
                                'application/json'
                        }
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to remove member.'
                );
            }

            await refreshAfterMembershipMutation(
                canonicalGroupId
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to remove member.'
            );
        }
    }


    function renderGroupMemberList(state) {
        const container =
            document.getElementById(
                'dashMembersList'
            );

        if (!container) {
            return;
        }

        container.replaceChildren();

        renderLeadershipSummary(
            state
        );

        if (
            !Array.isArray(
                state.members
            ) ||
            state.members.length === 0
        ) {
            const empty =
                document.createElement(
                    'p'
                );

            empty.className =
                'fog-group-empty';

            empty.textContent =
                'No members found.';

            container.appendChild(
                empty
            );

            return;
        }

        const capabilities =
            currentGroupCapabilities(
                state
            );

        state.members.forEach(
            member => {
                const row =
                    document.createElement(
                        'div'
                    );

                row.className =
                    'fog-group-member-row';

                const identity =
                    document.createElement(
                        'div'
                    );

                identity.className =
                    'fog-group-member-identity';

                const avatar =
                    createAvatar(
                        member
                    );

                avatar.classList.add(
                    'fog-group-member-avatar'
                );

                identity.appendChild(
                    avatar
                );

                const details =
                    document.createElement(
                        'div'
                    );

                details.className =
                    'fog-group-member-details';

                const heading =
                    document.createElement(
                        'div'
                    );

                heading.className =
                    'fog-group-member-heading';

                const name =
                    document.createElement(
                        'strong'
                    );

                name.textContent =
                    String(
                        member.name ||
                        'Member'
                    );

                heading.appendChild(
                    name
                );

                if (
                    member.status ===
                    'Approved'
                ) {
                    heading.appendChild(
                        createRoleBadge(
                            member.group_role
                        )
                    );
                }

                if (
                    member.status ===
                    'Pending'
                ) {
                    heading.appendChild(
                        createStatusBadge(
                            'Pending'
                        )
                    );
                }

                details.appendChild(
                    heading
                );

                const activity =
                    document.createElement(
                        'small'
                    );

                activity.className =
                    'fog-group-member-activity';

                activity.textContent =
                    isActiveTodayManila(
                        member.last_active
                    )
                        ? '🟢 Active today'
                        : '⚪ Offline';

                details.appendChild(
                    activity
                );

                identity.appendChild(
                    details
                );

                row.appendChild(
                    identity
                );

                const actions =
                    document.createElement(
                        'div'
                    );

                actions.className =
                    'fog-group-member-actions';

                const role =
                    member.group_role;

                const approved =
                    member.status ===
                    'Approved';

                if (
                    approved &&
                    role !== 'Owner' &&
                    capabilities
                        .canChangeRoles
                ) {
                    if (
                        role === 'Admin'
                    ) {
                        actions.appendChild(
                            createManagementButton(
                                'Remove Admin',
                                'fog-group-manage-button--secondary',
                                () =>
                                    changeGroupMemberRole(
                                        state.groupId,
                                        member,
                                        'Member'
                                    )
                            )
                        );
                    } else if (
                        state.adminCount < 4
                    ) {
                        actions.appendChild(
                            createManagementButton(
                                'Make Admin',
                                'fog-group-manage-button--primary',
                                () =>
                                    changeGroupMemberRole(
                                        state.groupId,
                                        member,
                                        'Admin'
                                    )
                            )
                        );
                    } else {
                        const limit =
                            document.createElement(
                                'span'
                            );

                        limit.className =
                            'fog-group-admin-limit';

                        limit.textContent =
                            'Admin limit reached';

                        actions.appendChild(
                            limit
                        );
                    }
                }

                let mayRemove =
                    false;

                if (
                    approved &&
                    role === 'Member'
                ) {
                    mayRemove =
                        capabilities
                            .canRemoveRegular;
                }

                if (
                    approved &&
                    role === 'Admin'
                ) {
                    mayRemove =
                        capabilities
                            .canRemoveAdmin;
                }

                if (mayRemove) {
                    actions.appendChild(
                        createManagementButton(
                            'Remove',
                            'fog-group-manage-button--danger',
                            () =>
                                removeGroupMember(
                                    state.groupId,
                                    member
                                )
                        )
                    );
                }

                if (
                    actions
                        .childElementCount >
                    0
                ) {
                    row.appendChild(
                        actions
                    );
                }

                container.appendChild(
                    row
                );
            }
        );
    }


    function identifyAdminCards() {
        const privacy =
            document.getElementById(
                'dashAdminPrivacy'
            );

        const pending =
            document.getElementById(
                'dashAdminPendingList'
            );

        const invite =
            document.getElementById(
                'adminInviteSearch'
            );

        if (
            privacy &&
            privacy.parentElement
        ) {
            privacy.parentElement.id =
                'fogGroupPrivacyAdminCard';
        }

        if (
            pending &&
            pending.parentElement
        ) {
            pending.parentElement.id =
                'fogGroupPendingAdminCard';
        }

        if (
            invite &&
            invite.parentElement &&
            invite.parentElement
                .parentElement
        ) {
            invite.parentElement
                .parentElement.id =
                'fogGroupInviteAdminCard';
        }
    }


    function applyAdminVisibility(state) {
        identifyAdminCards();

        const capabilities =
            currentGroupCapabilities(
                state
            );

        const adminButton =
            document.getElementById(
                'btnDashAdmin'
            );

        if (adminButton) {
            adminButton.style.display =
                capabilities
                    .canOpenAdminTab
                    ? 'inline-block'
                    : 'none';
        }

        const privacyCard =
            document.getElementById(
                'fogGroupPrivacyAdminCard'
            );

        const pendingCard =
            document.getElementById(
                'fogGroupPendingAdminCard'
            );

        const inviteCard =
            document.getElementById(
                'fogGroupInviteAdminCard'
            );

        const gamesCard =
            document.getElementById(
                'fogGroupGamesAdminCard'
            );

        const gamesToggle =
            document.getElementById(
                'dashGamesEnabled'
            );

        if (privacyCard) {
            privacyCard.style.display =
                capabilities
                    .canManagePrivacy
                    ? ''
                    : 'none';
        }

        if (pendingCard) {
            pendingCard.style.display =
                capabilities
                    .canProcessPending
                    ? ''
                    : 'none';
        }

        if (inviteCard) {
            inviteCard.style.display =
                capabilities
                    .canInvite
                    ? ''
                    : 'none';
        }

        if (gamesCard) {
            gamesCard.style.display =
                state.groupType ===
                    'campfire' &&
                capabilities
                    .canManageGames
                    ? ''
                    : 'none';
        }

        if (gamesToggle) {
            gamesToggle.checked =
                state.gamesEnabled === 1;
        }

        const adminTab =
            document.getElementById(
                'dashTabAdmin'
            );

        if (
            adminTab &&
            !capabilities
                .canOpenAdminTab &&
            adminTab.style.display !==
                'none'
        ) {
            adminTab.style.display =
                'none';

            if (
                typeof root
                    .switchDashTab ===
                    'function'
            ) {
                root.switchDashTab(
                    'members'
                );
            }
        }
    }


    async function saveCampfireGamesEligibility() {
        const groupId =
            positiveCanonicalId(
                groupManagementState.groupId ||
                currentGroupId()
            );

        const toggle =
            document.getElementById(
                'dashGamesEnabled'
            );

        const button =
            document.getElementById(
                'dashGamesEnabledSave'
            );

        const status =
            document.getElementById(
                'dashGamesEnabledStatus'
            );

        if (
            !groupId ||
            !toggle ||
            !button
        ) {
            return;
        }

        const requested =
            toggle.checked ? 1 : 0;

        button.disabled = true;
        if (status) {
            status.textContent =
                'Saving Games eligibility...';
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${groupId}/games-enabled`,
                    {
                        method: 'PATCH',
                        headers: {
                            'Content-Type':
                                'application/json',
                            Accept:
                                'application/json'
                        },
                        body:
                            JSON.stringify({
                                games_enabled:
                                    requested
                            })
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to save Games eligibility.'
                );
            }

            groupManagementState
                .gamesEnabled = requested;

            if (
                root.V2Discipleship &&
                Array.isArray(
                    root.V2Discipleship
                        .groupsData
                )
            ) {
                const group =
                    root.V2Discipleship
                        .groupsData
                        .find(
                            entry =>
                                positiveCanonicalId(
                                    entry.id
                                ) === groupId
                        );

                if (group) {
                    group.games_enabled =
                        requested;
                }
            }

            if (status) {
                status.textContent =
                    requested === 1
                        ? 'This Campfire is now eligible for Games and Challenges.'
                        : 'Games eligibility is disabled for this Campfire.';
            }

            if (
                root.CampfireChallengeUI &&
                typeof root
                    .CampfireChallengeUI
                    .load === 'function'
            ) {
                void root
                    .CampfireChallengeUI
                    .load(true);
            }
        } catch (error) {
            toggle.checked =
                groupManagementState
                    .gamesEnabled === 1;

            if (status) {
                status.textContent =
                    error.message ||
                    'Unable to save Games eligibility.';
            }
        } finally {
            button.disabled = false;
        }
    }


    async function processGroupMemberRequest(
        groupId,
        youthId,
        status
    ) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId
            );

        const canonicalYouthId =
            positiveCanonicalId(
                youthId
            );

        if (
            !canonicalGroupId ||
            !canonicalYouthId ||
            (
                status !==
                    'Approved' &&
                status !==
                    'Denied'
            )
        ) {
            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${canonicalGroupId}/members/${canonicalYouthId}/status`,
                    {
                        method:
                            'POST',
                        headers: {
                            'Content-Type':
                                'application/json',
                            Accept:
                                'application/json'
                        },
                        body:
                            JSON.stringify({
                                status
                            })
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to process membership request.'
                );
            }

            await refreshAfterMembershipMutation(
                canonicalGroupId
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to process membership request.'
            );
        }
    }


    function renderPendingMembers(state) {
        const container =
            document.getElementById(
                'dashAdminPendingList'
            );

        if (!container) {
            return;
        }

        container.replaceChildren();

        const capabilities =
            currentGroupCapabilities(
                state
            );

        if (
            !capabilities
                .canProcessPending
        ) {
            const note =
                document.createElement(
                    'p'
                );

            note.className =
                'fog-group-empty';

            note.textContent =
                'You do not have permission to process member requests.';

            container.appendChild(
                note
            );

            return;
        }

        const pending =
            state.members.filter(
                member =>
                    member.status ===
                    'Pending'
            );

        if (
            pending.length === 0
        ) {
            const none =
                document.createElement(
                    'p'
                );

            none.className =
                'fog-group-empty';

            none.textContent =
                'No pending requests at this time.';

            container.appendChild(
                none
            );

            return;
        }

        pending.forEach(
            member => {
                const row =
                    document.createElement(
                        'div'
                    );

                row.className =
                    'fog-group-pending-row';

                const identity =
                    document.createElement(
                        'div'
                    );

                identity.className =
                    'fog-group-member-identity';

                const avatar =
                    createAvatar(
                        member
                    );

                avatar.classList.add(
                    'fog-group-member-avatar'
                );

                identity.appendChild(
                    avatar
                );

                const name =
                    document.createElement(
                        'strong'
                    );

                name.textContent =
                    String(
                        member.name ||
                        'Member'
                    );

                identity.appendChild(
                    name
                );

                row.appendChild(
                    identity
                );

                const actions =
                    document.createElement(
                        'div'
                    );

                actions.className =
                    'fog-group-member-actions';

                actions.appendChild(
                    createManagementButton(
                        'Approve',
                        'fog-group-manage-button--approve',
                        () =>
                            processGroupMemberRequest(
                                state.groupId,
                                member.id,
                                'Approved'
                            )
                    )
                );

                actions.appendChild(
                    createManagementButton(
                        'Deny',
                        'fog-group-manage-button--danger',
                        () =>
                            processGroupMemberRequest(
                                state.groupId,
                                member.id,
                                'Denied'
                            )
                    )
                );

                row.appendChild(
                    actions
                );

                container.appendChild(
                    row
                );
            }
        );
    }


    async function refreshGroupManagementUI(
        groupId,
        options = {}
    ) {
        const canonicalGroupId =
            positiveCanonicalId(
                groupId ||
                currentGroupId()
            );

        if (!canonicalGroupId) {
            return;
        }

        const members =
            await fetchGroupRoster(
                canonicalGroupId
            );

        const state =
            deriveGroupManagementState(
                canonicalGroupId,
                members
            );

        applyAdminVisibility(
            state
        );

        if (
            options.renderMembers !==
            false
        ) {
            renderGroupMemberList(
                state
            );
        }

        if (
            options.renderPending !==
            false
        ) {
            renderPendingMembers(
                state
            );
        }
    }


    function createSafeSearchResult(
        person,
        onSelect
    ) {
        const row =
            document.createElement(
                'button'
            );

        row.type =
            'button';

        row.className =
            'fog-group-search-result';

        const avatar =
            createAvatar(
                person
            );

        avatar.classList.add(
            'fog-group-search-avatar'
        );

        row.appendChild(
            avatar
        );

        const name =
            document.createElement(
                'span'
            );

        name.textContent =
            String(
                person.name ||
                'Member'
            );

        row.appendChild(
            name
        );

        row.addEventListener(
            'click',
            event => {
                event.preventDefault();

                onSelect(
                    person
                );
            }
        );

        return row;
    }


    async function searchPortalMembers(query) {
        const response =
            await root.fetch(
                '/api/admin/users/search?q=' +
                encodeURIComponent(
                    query
                ),
                {
                    headers: {
                        Accept:
                            'application/json'
                    }
                }
            );

        const data =
            await readJsonResponse(
                response
            );

        if (
            !response.ok ||
            !Array.isArray(data)
        ) {
            throw new Error(
                (
                    data &&
                    data.error
                ) ||
                'Unable to search members.'
            );
        }

        return data;
    }


    async function renderMemberSearch(
        input,
        dropdown,
        onSelect
    ) {
        if (
            !input ||
            !dropdown
        ) {
            return;
        }

        const query =
            input.value.trim();

        if (
            query.length < 3
        ) {
            dropdown.style.display =
                'none';

            dropdown.replaceChildren();

            return;
        }

        try {
            const matches =
                await searchPortalMembers(
                    query
                );

            dropdown.replaceChildren();

            if (
                matches.length === 0
            ) {
                const none =
                    document.createElement(
                        'div'
                    );

                none.className =
                    'fog-group-search-empty';

                none.textContent =
                    'No members found';

                dropdown.appendChild(
                    none
                );
            } else {
                matches.forEach(
                    person => {
                        dropdown.appendChild(
                            createSafeSearchResult(
                                person,
                                onSelect
                            )
                        );
                    }
                );
            }

            dropdown.style.display =
                'block';
        } catch (error) {
            dropdown.replaceChildren();

            const failure =
                document.createElement(
                    'div'
                );

            failure.className =
                'fog-group-search-empty fog-group-search-error';

            failure.textContent =
                error.message ||
                'Unable to search members.';

            dropdown.appendChild(
                failure
            );

            dropdown.style.display =
                'block';
        }
    }


    function selectInviteMember(person) {
        const id =
            positiveCanonicalId(
                person &&
                person.id
            );

        const input =
            document.getElementById(
                'adminInviteSearch'
            );

        const hidden =
            document.getElementById(
                'adminInviteYouthId'
            );

        const dropdown =
            document.getElementById(
                'adminInviteDropdown'
            );

        if (
            !id ||
            !input ||
            !hidden
        ) {
            return;
        }

        const name =
            String(
                person.name ||
                ''
            );

        hidden.value =
            String(id);

        input.value =
            name;

        input.dataset
            .selectedName =
            name;

        if (dropdown) {
            dropdown.style.display =
                'none';

            dropdown.replaceChildren();
        }
    }


    async function submitGroupAdminInvite() {
        const groupId =
            currentGroupId();

        const hidden =
            document.getElementById(
                'adminInviteYouthId'
            );

        const input =
            document.getElementById(
                'adminInviteSearch'
            );

        const youthId =
            positiveCanonicalId(
                hidden &&
                hidden.value
            );

        if (
            !groupId ||
            !youthId
        ) {
            root.alert(
                'Please search and select a member first.'
            );

            input?.focus();

            return;
        }

        try {
            const response =
                await root.fetch(
                    `/api/small-groups/${groupId}/invite`,
                    {
                        method:
                            'POST',
                        headers: {
                            'Content-Type':
                                'application/json',
                            Accept:
                                'application/json'
                        },
                        body:
                            JSON.stringify({
                                youth_id:
                                    youthId
                            })
                    }
                );

            const data =
                await readJsonResponse(
                    response
                );

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.error ||
                    'Unable to add member.'
                );
            }

            if (input) {
                input.value =
                    '';

                delete input.dataset
                    .selectedName;
            }

            if (hidden) {
                hidden.value =
                    '';
            }

            const dropdown =
                document.getElementById(
                    'adminInviteDropdown'
                );

            if (dropdown) {
                dropdown.style.display =
                    'none';

                dropdown.replaceChildren();
            }

            await refreshAfterMembershipMutation(
                groupId
            );

            root.alert(
                'Member successfully added to the group.'
            );
        } catch (error) {
            root.alert(
                error.message ||
                'Unable to add member.'
            );
        }
    }


    function selectOwnerSearchResult(
        mode,
        person
    ) {
        const id =
            positiveCanonicalId(
                person &&
                person.id
            );

        if (!id) {
            return;
        }

        const createMode =
            mode === 'create';

        const input =
            document.getElementById(
                createMode
                    ? 'sgLeaderSearch'
                    : 'editSgLeaderSearch'
            );

        const hidden =
            document.getElementById(
                createMode
                    ? 'sgCreateLeaderId'
                    : 'editSgLeaderId'
            );

        const dropdown =
            document.getElementById(
                createMode
                    ? 'sgLeaderDropdown'
                    : 'editSgLeaderDropdown'
            );

        if (
            !input ||
            !hidden
        ) {
            return;
        }

        const name =
            String(
                person.name ||
                ''
            );

        input.value =
            name;

        input.dataset
            .selectedName =
            name;

        hidden.value =
            String(id);

        if (dropdown) {
            dropdown.style.display =
                'none';

            dropdown.replaceChildren();
        }
    }


    function configureOwnerFields() {
        const createInput =
            document.getElementById(
                'sgLeaderSearch'
            );

        const createHidden =
            document.getElementById(
                'sgCreateLeaderId'
            );

        const editInput =
            document.getElementById(
                'editSgLeaderSearch'
            );

        const editHidden =
            document.getElementById(
                'editSgLeaderId'
            );

        if (createInput) {
            const label =
                createInput
                    .closest(
                        '.form-group'
                    )
                    ?.querySelector(
                        'label'
                    );

            if (label) {
                label.textContent =
                    'Owner *';
            }

            createInput.placeholder =
                'Search and select the group Owner...';

            createInput.setAttribute(
                'aria-required',
                'true'
            );

            createInput.addEventListener(
                'input',
                () => {
                    const selected =
                        createInput
                            .dataset
                            .selectedName ||
                        '';

                    if (
                        createHidden &&
                        createInput.value !==
                            selected
                    ) {
                        createHidden.value =
                            '';
                    }
                }
            );
        }

        if (editInput) {
            const label =
                editInput
                    .closest(
                        '.form-group'
                    )
                    ?.querySelector(
                        'label'
                    );

            if (label) {
                label.textContent =
                    'Owner / Transfer Ownership';
            }

            editInput.placeholder =
                'Search a member only when transferring ownership...';

            editInput.addEventListener(
                'input',
                () => {
                    const selected =
                        editInput
                            .dataset
                            .selectedName ||
                        '';

                    if (
                        editHidden &&
                        selected &&
                        editInput.value !==
                            selected
                    ) {
                        editHidden.value =
                            '';
                    }
                }
            );
        }

        const inviteInput =
            document.getElementById(
                'adminInviteSearch'
            );

        const inviteHidden =
            document.getElementById(
                'adminInviteYouthId'
            );

        if (inviteInput) {
            inviteInput.addEventListener(
                'input',
                () => {
                    const selected =
                        inviteInput
                            .dataset
                            .selectedName ||
                        '';

                    if (
                        inviteHidden &&
                        inviteInput.value !==
                            selected
                    ) {
                        inviteHidden.value =
                            '';
                    }
                }
            );
        }
    }


    function installManagementStyles() {
        if (
            document.getElementById(
                'fogGroupManagementStyles'
            )
        ) {
            return;
        }

        const style =
            document.createElement(
                'style'
            );

        style.id =
            'fogGroupManagementStyles';

        style.textContent = `
            .fog-group-leadership-summary {
                display:flex;
                flex-direction:column;
                gap:4px;
                margin:4px 0 14px;
                padding:12px 14px;
                border:1px solid #FED7AA;
                border-left:4px solid var(--primary,#FF6B00);
                border-radius:10px;
                background:#FFF7ED;
            }

            .fog-group-leadership-title {
                color:#9A3412;
                font-size:0.88rem;
            }

            .fog-group-leadership-note {
                color:#78716C;
                font-size:0.76rem;
            }

            .fog-group-leadership-note--warning {
                color:#B45309;
                font-weight:700;
            }

            .fog-group-member-row,
            .fog-group-pending-row {
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:12px;
                margin-bottom:9px;
                padding:11px 12px;
                border:1px solid #E2E8F0;
                border-radius:10px;
                background:#FFF;
                box-shadow:0 2px 4px rgba(15,23,42,0.03);
            }

            .fog-group-member-identity {
                display:flex;
                align-items:center;
                gap:10px;
                min-width:0;
            }

            .fog-group-member-avatar {
                width:36px !important;
                height:36px !important;
                flex:0 0 36px !important;
            }

            .fog-group-search-avatar {
                width:30px !important;
                height:30px !important;
                flex:0 0 30px !important;
            }

            .fog-group-member-details {
                min-width:0;
            }

            .fog-group-member-heading {
                display:flex;
                align-items:center;
                flex-wrap:wrap;
                gap:6px;
                color:var(--text-main);
                font-size:0.91rem;
            }

            .fog-group-member-activity {
                display:block;
                margin-top:3px;
                color:var(--text-muted);
                font-size:0.72rem;
            }

            .fog-group-role-badge,
            .fog-group-status-badge {
                display:inline-flex;
                align-items:center;
                padding:3px 7px;
                border-radius:999px;
                font-size:0.65rem;
                font-weight:800;
                line-height:1;
            }

            .fog-group-role-badge--owner {
                background:#FFEDD5;
                color:#C2410C;
            }

            .fog-group-role-badge--admin {
                background:#DBEAFE;
                color:#1D4ED8;
            }

            .fog-group-role-badge--member {
                background:#F1F5F9;
                color:#475569;
            }

            .fog-group-status-badge--pending {
                background:#FEF3C7;
                color:#B45309;
            }

            .fog-group-member-actions {
                display:flex;
                flex-wrap:wrap;
                justify-content:flex-end;
                gap:6px;
                flex:0 0 auto;
            }

            .fog-group-manage-button {
                appearance:none;
                border:1px solid #CBD5E1;
                border-radius:7px;
                padding:6px 8px;
                background:#FFF;
                color:#475569;
                cursor:pointer;
                font:inherit;
                font-size:0.68rem;
                font-weight:800;
                line-height:1.15;
            }

            .fog-group-manage-button:hover,
            .fog-group-manage-button:focus-visible {
                border-color:var(--primary,#FF6B00);
            }

            .fog-group-manage-button--primary {
                border-color:#BFDBFE;
                background:#EFF6FF;
                color:#1D4ED8;
            }

            .fog-group-manage-button--secondary {
                background:#F8FAFC;
                color:#475569;
            }

            .fog-group-manage-button--approve {
                border-color:#A7F3D0;
                background:#ECFDF5;
                color:#047857;
            }

            .fog-group-manage-button--danger {
                border-color:#FECACA;
                background:#FEF2F2;
                color:#B91C1C;
            }

            .fog-group-admin-limit {
                align-self:center;
                color:#B45309;
                font-size:0.67rem;
                font-weight:700;
            }

            .fog-group-empty {
                margin:8px 0;
                color:var(--text-muted);
                text-align:center;
                font-size:0.84rem;
            }

            .fog-group-search-result {
                appearance:none;
                display:flex;
                align-items:center;
                gap:9px;
                width:100%;
                padding:9px 10px;
                border:0;
                border-bottom:1px solid #E2E8F0;
                background:#FFF;
                color:var(--text-main);
                cursor:pointer;
                text-align:left;
                font:inherit;
                font-size:0.9rem;
                font-weight:600;
            }

            .fog-group-search-result:hover,
            .fog-group-search-result:focus-visible {
                background:#F8FAFC;
            }

            .fog-group-search-empty {
                padding:10px;
                color:var(--text-muted);
                text-align:center;
                font-size:0.84rem;
            }

            .fog-group-search-error {
                color:#B91C1C;
            }

            @media (max-width:600px) {
                .fog-group-member-row,
                .fog-group-pending-row {
                    align-items:flex-start;
                    flex-direction:column;
                }

                .fog-group-member-actions {
                    width:100%;
                    justify-content:flex-end;
                }
            }
        `;

        document.head.appendChild(
            style
        );
    }


    function installGroupManagementEnhancements() {
        const previousOpenGroupDashboard =
            root.openGroupDashboard;

        const previousSwitchDashTab =
            root.switchDashTab;

        const previousCreateSmallGroup =
            root.V2Discipleship &&
            root.V2Discipleship
                .createSmallGroup;

        configureOwnerFields();

        const gamesEligibilityButton =
            document.getElementById(
                'dashGamesEnabledSave'
            );

        if (
            gamesEligibilityButton &&
            gamesEligibilityButton
                .dataset.bound !== 'true'
        ) {
            gamesEligibilityButton
                .dataset.bound = 'true';

            gamesEligibilityButton
                .addEventListener(
                    'click',
                    saveCampfireGamesEligibility
                );
        }


        root.loadGroupMembers =
            async function loadManagedGroupMembers() {
                const groupId =
                    currentGroupId();

                const container =
                    document.getElementById(
                        'dashMembersList'
                    );

                if (
                    !groupId ||
                    !container
                ) {
                    return;
                }

                container.replaceChildren();

                const loading =
                    document.createElement(
                        'p'
                    );

                loading.className =
                    'fog-group-empty';

                loading.textContent =
                    'Loading members...';

                container.appendChild(
                    loading
                );

                try {
                    await refreshGroupManagementUI(
                        groupId,
                        {
                            renderMembers:
                                true,
                            renderPending:
                                true
                        }
                    );
                } catch (error) {
                    container.replaceChildren();

                    const failure =
                        document.createElement(
                            'p'
                        );

                    failure.className =
                        'fog-group-empty';

                    failure.textContent =
                        error.message ||
                        'Unable to load members.';

                    container.appendChild(
                        failure
                    );
                }
            };


        root.loadAdminPendingMembers =
            async function loadSafeAdminPendingMembers(
                groupId
            ) {
                try {
                    await refreshGroupManagementUI(
                        groupId,
                        {
                            renderMembers:
                                true,
                            renderPending:
                                true
                        }
                    );
                } catch (error) {
                    const container =
                        document.getElementById(
                            'dashAdminPendingList'
                        );

                    if (container) {
                        container.replaceChildren();

                        const failure =
                            document.createElement(
                                'p'
                            );

                        failure.className =
                            'fog-group-empty';

                        failure.textContent =
                            error.message ||
                            'Unable to load pending requests.';

                        container.appendChild(
                            failure
                        );
                    }
                }
            };


        root.processMemberRequest =
            processGroupMemberRequest;


        root.filterAdminInvite =
            async function filterSafeAdminInvite() {
                await renderMemberSearch(
                    document.getElementById(
                        'adminInviteSearch'
                    ),
                    document.getElementById(
                        'adminInviteDropdown'
                    ),
                    selectInviteMember
                );
            };


        root.selectAdminInvite =
            function selectSafeAdminInvite(
                id,
                name
            ) {
                selectInviteMember({
                    id,
                    name
                });
            };


        root.submitAdminInvite =
            submitGroupAdminInvite;


        if (
            root.V2Discipleship
        ) {
            root.V2Discipleship
                .filterLeaderSearch =
                async function filterOwnerSearch() {
                    await renderMemberSearch(
                        document.getElementById(
                            'sgLeaderSearch'
                        ),
                        document.getElementById(
                            'sgLeaderDropdown'
                        ),
                        person =>
                            selectOwnerSearchResult(
                                'create',
                                person
                            )
                    );
                };


            root.V2Discipleship
                .filterEditLeaderSearch =
                async function filterEditOwnerSearch() {
                    await renderMemberSearch(
                        document.getElementById(
                            'editSgLeaderSearch'
                        ),
                        document.getElementById(
                            'editSgLeaderDropdown'
                        ),
                        person =>
                            selectOwnerSearchResult(
                                'edit',
                                person
                            )
                    );
                };


            root.V2Discipleship
                .selectLeader =
                function selectCreateOwner(
                    id,
                    name
                ) {
                    selectOwnerSearchResult(
                        'create',
                        {
                            id,
                            name
                        }
                    );
                };


            root.V2Discipleship
                .selectEditLeader =
                function selectEditOwner(
                    id,
                    name
                ) {
                    selectOwnerSearchResult(
                        'edit',
                        {
                            id,
                            name
                        }
                    );
                };


            if (
                typeof previousCreateSmallGroup ===
                'function'
            ) {
                root.V2Discipleship
                    .createSmallGroup =
                    function createSmallGroupWithRequiredOwner(
                        event
                    ) {
                        const ownerId =
                            positiveCanonicalId(
                                document
                                    .getElementById(
                                        'sgCreateLeaderId'
                                    )
                                    ?.value
                            );

                        if (!ownerId) {
                            if (
                                event &&
                                typeof event
                                    .preventDefault ===
                                    'function'
                            ) {
                                event.preventDefault();
                            }

                            root.alert(
                                'Please search and select a valid Owner before creating the group.'
                            );

                            document
                                .getElementById(
                                    'sgLeaderSearch'
                                )
                                ?.focus();

                            return false;
                        }

                        return previousCreateSmallGroup
                            .apply(
                                this,
                                arguments
                            );
                    };
            }
        }


        if (
            typeof previousOpenGroupDashboard ===
            'function'
        ) {
            root.openGroupDashboard =
                function openGroupDashboardWithManagement(
                    id,
                    name,
                    logo,
                    leaderName,
                    leaderId
                ) {
                    root.__fogCurrentGroupLeaderId =
                        positiveCanonicalId(
                            leaderId
                        );

                    const result =
                        previousOpenGroupDashboard
                            .apply(
                                this,
                                arguments
                            );

                    root.setTimeout(
                        () => {
                            void refreshGroupManagementUI(
                                id,
                                {
                                    renderMembers:
                                        true,
                                    renderPending:
                                        true
                                }
                            ).catch(
                                error => {
                                    console.error(
                                        'Unable to initialize group management UI',
                                        error
                                    );
                                }
                            );
                        },
                        0
                    );

                    return result;
                };
        }


        if (
            typeof previousSwitchDashTab ===
            'function'
        ) {
            root.switchDashTab =
                function switchDashTabWithManagement(
                    tabName
                ) {
                    const result =
                        previousSwitchDashTab
                            .apply(
                                this,
                                arguments
                            );

                    if (
                        tabName ===
                        'members'
                    ) {
                        void root
                            .loadGroupMembers();
                    }

                    if (
                        tabName ===
                        'admin'
                    ) {
                        const groupId =
                            currentGroupId();

                        if (groupId) {
                            void refreshGroupManagementUI(
                                groupId,
                                {
                                    renderMembers:
                                        true,
                                    renderPending:
                                        true
                                }
                            ).catch(
                                error => {
                                    console.error(
                                        'Unable to refresh Admin tab',
                                        error
                                    );
                                }
                            );
                        }
                    }

                    return result;
                };
        }
    }


    installStyles();
    installManagementStyles();
    installGroupManagementEnhancements();

})(typeof window !== 'undefined' ? window : globalThis);
