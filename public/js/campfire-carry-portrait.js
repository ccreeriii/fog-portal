(function portraitCarryExperience(root) {
    'use strict';

    const document = root.document;

    if (!document) return;

    const VERSE =
        '“Encourage one another and build each other up.” · 1 Thessalonians 5:11';

    let queued = false;

    function byId(id) {
        return document.getElementById(id);
    }

    function firstNameFromProfile() {
        const profileName =
            byId('myProfileName');

        const fullName =
            String(
                profileName &&
                profileName.textContent
                    ? profileName.textContent
                    : ''
            ).trim();

        if (
            !fullName ||
            fullName ===
                'Community Member'
        ) {
            return '';
        }

        return (
            fullName
                .split(/\s+/)
                .filter(Boolean)[0] ||
            ''
        );
    }

    function syncHeaderIdentity() {
        const button =
            byId(
                'headerProfileAvatar'
            );

        const label =
            byId(
                'headerProfileFirstName'
            );

        /*
         * V5:
         * Keep the global portal header compact.
         * Member first-name identity belongs inside the active
         * Carry controller, not beside the global profile avatar.
         */
        if (label) {
            if (label.textContent) {
                label.textContent =
                    '';
            }

            label.hidden =
                true;
        }

        if (button) {
            button.setAttribute(
                'aria-label',
                'My Profile'
            );

            button.setAttribute(
                'title',
                'My Profile'
            );
        }
    }

    function removeLegacyLandscapeState() {
        document.documentElement
            .classList.remove(
                'carry-needs-landscape',
                'carry-landscape-session'
            );

        if (document.body) {
            document.body.classList.remove(
                'carry-needs-landscape',
                'carry-landscape-session'
            );
        }

        const legacyGate =
            byId(
                'campfireCarryLandscapeGate'
            );

        if (legacyGate) {
            legacyGate.remove();
        }

        document
            .querySelectorAll(
                '.carry-flame-controller'
            )
            .forEach(
                controller => {
                    controller
                        .classList.remove(
                            'carry-landscape-active',
                            'carry-landscape-session'
                        );
                }
            );
    }

    function currentMissionInstruction() {
        const prompt =
            byId(
                'campfireCarryFlamePrompt'
            );

        const value =
            String(
                prompt &&
                prompt.textContent
                    ? prompt.textContent
                    : ''
            ).trim();

        if (
            value &&
            value !==
                'Work together.'
        ) {
            return value;
        }

        return (
            'Move together, help one another reach the Flame, and carry it safely to the Beacon.'
        );
    }

    function syncSoulNoteCopy() {
        const copy =
            byId(
                'campfireCarryFlameSoulNoteCopy'
            );

        if (!copy) {
            return;
        }

        const instruction =
            currentMissionInstruction();

        if (
            copy.textContent !==
            instruction
        ) {
            copy.textContent =
                instruction;
        }
    }

function ensureSoulNote() {
        const controller =
            byId(
                'campfireCarryFlameController'
            ) ||
            document.querySelector(
                '.carry-flame-controller'
            );

        if (!controller) {
            return;
        }

        const header =
            controller.querySelector(
                '.carry-flame-controller__header'
            );

        const viewport =
            controller.querySelector(
                '.carry-flame-viewport--controller'
            );

        if (
            !header ||
            !viewport
        ) {
            return;
        }

        let note =
            byId(
                'campfireCarryFlameSoulNote'
            );

        if (!note) {
            note =
                document.createElement(
                    'aside'
                );

            note.id =
                'campfireCarryFlameSoulNote';

            note.className =
                'carry-flame-soul-note';

            note.setAttribute(
                'role',
                'note'
            );

            const label =
                document.createElement(
                    'span'
                );

            label.className =
                'carry-flame-soul-note__label';

            label.textContent =
                'Mission note';

            const copy =
                document.createElement(
                    'span'
                );

            copy.id =
                'campfireCarryFlameSoulNoteCopy';

            copy.className =
                'carry-flame-soul-note__copy';

            const verse =
                document.createElement(
                    'small'
                );

            verse.className =
                'carry-flame-soul-note__verse';

            verse.textContent =
                VERSE;

            note.append(
                label,
                copy,
                verse
            );
        }

        /*
         * V14 SOURCE OF TRUTH
         *
         * Mission Note is no longer a sibling whose position
         * can be changed by another controller layout layer.
         *
         * It is physically part of the visible PLAYER HEADER
         * and spans a new full-width row underneath:
         *
         *   Name / Roles     Stage / Timer / Help
         *   Mission Note
         *   -----------------------------
         *   Game
         */
        if (
            note.parentElement !== header ||
            note !== header.lastElementChild
        ) {
            header.appendChild(
                note
            );
        }

        note.classList.add(
            'carry-portrait-v14-header-note'
        );

        controller.classList.add(
            'carry-portrait-v14-final-layout'
        );

        syncSoulNoteCopy();
    }

    function sync() {
        queued = false;

        removeLegacyLandscapeState();
        syncHeaderIdentity();
        ensureSoulNote();
    }

    function scheduleSync() {
        if (queued) {
            return;
        }

        queued = true;

        if (
            typeof root
                .requestAnimationFrame ===
            'function'
        ) {
            root.requestAnimationFrame(
                sync
            );
        } else {
            root.setTimeout(
                sync,
                0
            );
        }
    }

    function boot() {
        sync();

        const observer =
            new MutationObserver(
                scheduleSync
            );

        observer.observe(
            document.body,
            {
                childList: true,
                subtree: true,
                characterData: true
            }
        );

        root.addEventListener(
            'resize',
            scheduleSync,
            {
                passive: true
            }
        );
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);

/* =========================================================
 * CARRY_PORTRAIT_SCREENSHOT_LAYOUT_V2
 *
 * Presentation-only refinement.
 * Does not create controller commands and does not alter
 * mission/physics state.
 * ========================================================= */
(function carryPortraitScreenshotLayoutV2(root) {
    'use strict';

    const document =
        root.document;

    if (!document) {
        return;
    }

    let queued =
        false;

    function byId(id) {
        return document.getElementById(
            id
        );
    }

    function mobileLayout() {
        return !(
            root.matchMedia &&
            root.matchMedia(
                '(min-width: 901px)'
            ).matches
        );
    }

    function controllerSlotText() {
        const node =
            byId(
                'campfireChallengeControllerStateTitle'
            );

        const text =
            String(
                node &&
                node.textContent
                    ? node.textContent
                    : ''
            ).trim();

        if (
            !/^Controller\s*[·•-]\s*Slot\s+\d+/i
                .test(text)
        ) {
            return '';
        }

        return text;
    }

    /*
     * CARRY PORTRAIT V6
     *
     * The actual Carry controller must NOT be re-homed while
     * Claim Controller or Recover Control is still being shown.
     *
     * When ownership is usable, move the original runtime node
     * into a dedicated portrait mount. No cloning is used.
     */
    function ensurePortraitMount() {
        const lobbyActive =
            byId(
                'campfireChallengeLobbyActive'
            );

        if (!lobbyActive) {
            return null;
        }

        let mount =
            byId(
                'campfireCarryPortraitMount'
            );

        if (!mount) {
            mount =
                document.createElement(
                    'div'
                );

            mount.id =
                'campfireCarryPortraitMount';

            mount.className =
                'carry-portrait-runtime-mount';

            mount.hidden =
                true;

            const liveEngine =
                byId(
                    'campfireChallengeLiveEngine'
                );

            if (
                liveEngine &&
                liveEngine.parentElement ===
                    lobbyActive
            ) {
                lobbyActive.insertBefore(
                    mount,
                    liveEngine
                );
            } else {
                lobbyActive.prepend(
                    mount
                );
            }
        }

        return mount;
    }

    function syncControllerPlacement() {
        const controller =
            byId(
                'campfireCarryFlameController'
            );

        const consoleNode =
            byId(
                'campfireChallengeControllerConsole'
            );

        if (
            !controller ||
            !consoleNode
        ) {
            return;
        }

        const mount =
            ensurePortraitMount();

        if (!mobileLayout()) {
            controller.classList.remove(
                'carry-portrait-controller-fallback',
                'carry-portrait-v6-active'
            );

            if (
                mount &&
                !mount.hidden
            ) {
                mount.hidden =
                    true;
            }

            if (
                controller.parentElement !==
                    consoleNode
            ) {
                consoleNode.appendChild(
                    controller
                );
            }

            return;
        }

        const usable =
            controllerGameplayReady();

        controller.classList.toggle(
            'carry-portrait-controller-fallback',
            !usable
        );

        if (!usable) {
            if (
                mount &&
                !mount.hidden
            ) {
                mount.hidden =
                    true;
            }

            if (
                controller.parentElement !==
                    consoleNode
            ) {
                consoleNode.appendChild(
                    controller
                );
            }

            return;
        }

        if (!mount) {
            return;
        }

        if (mount.hidden) {
            mount.hidden =
                false;
        }

        if (
            controller.parentElement !==
                mount
        ) {
            mount.appendChild(
                controller
            );
        }

        controller.classList.add(
            'carry-portrait-v6-active'
        );
    }

    /*
     * CARRY PORTRAIT V4
     *
     * Presentation readiness must follow what the player can
     * actually use, not only the legacy Controller State CSS class.
     *
     * A valid portrait Carry surface requires:
     *   - mobile layout,
     *   - the real Carry controller to be mounted and visible,
     *   - a rendered YOU · K# player identity,
     *   - neither Claim nor Recover currently being offered.
     *
     * If a lease becomes unusable, the core Challenge renderer
     * exposes Recover Control again. That immediately makes this
     * return false so the fallback console becomes visible.
     */
    function controllerGameplayReady() {
        if (!mobileLayout()) {
            return false;
        }

        const controller =
            byId(
                'campfireCarryFlameController'
            );

        const role =
            byId(
                'campfireCarryFlameRole'
            );

        const claim =
            byId(
                'campfireChallengeControllerClaim'
            );

        const recover =
            byId(
                'campfireChallengeControllerRecover'
            );

        const roleText =
            String(
                role &&
                role.textContent
                    ? role.textContent
                    : ''
            ).trim();

        const ownsKeeper =
            /\bYOU\b[\s\S]*\bK\d+\b/i
                .test(
                    roleText
                );

        const fallbackVisible =
            Boolean(
                (
                    claim &&
                    !claim.hidden
                ) ||
                (
                    recover &&
                    !recover.hidden
                )
            );

        return Boolean(
            controller &&
            !controller.hidden &&
            ownsKeeper &&
            !fallbackVisible
        );
    }

    function setV6Important(
        node,
        property,
        value
    ) {
        if (!node) {
            return;
        }

        if (
            node.style.getPropertyValue(
                property
            ) === value &&
            node.style.getPropertyPriority(
                property
            ) === 'important'
        ) {
            return;
        }

        node.style.setProperty(
            property,
            value,
            'important'
        );
    }

    function removeV6Property(
        node,
        property
    ) {
        if (
            node &&
            node.style.getPropertyValue(
                property
            )
        ) {
            node.style.removeProperty(
                property
            );
        }
    }

    function clearPortraitV6Geometry() {
        const controller =
            byId(
                'campfireCarryFlameController'
            );

        if (!controller) {
            return;
        }

        const viewport =
            controller.querySelector(
                '.carry-flame-viewport--controller'
            );

        const canvas =
            byId(
                'campfireCarryFlameControllerCanvas'
            );

        const soulNote =
            byId(
                'campfireCarryFlameSoulNote'
            );

        const gamepad =
            controller.querySelector(
                '.carry-flame-gamepad'
            );

        [
            'display',
            'width',
            'height',
            'min-height',
            'max-height',
            'max-width',
            'overflow',
            'align-content',
            'grid-template-rows'
        ].forEach(
            property =>
                removeV6Property(
                    controller,
                    property
                )
        );

        [
            'display',
            'position',
            'width',
            'height',
            'min-width',
            'min-height',
            'max-width',
            'max-height',
            'aspect-ratio',
            'margin',
            'overflow',
            'flex'
        ].forEach(
            property =>
                removeV6Property(
                    viewport,
                    property
                )
        );

        [
            'display',
            'position',
            'inset',
            'width',
            'height',
            'min-width',
            'min-height',
            'max-width',
            'max-height',
            'margin',
            'padding'
        ].forEach(
            property =>
                removeV6Property(
                    canvas,
                    property
                )
        );

        [
            'display',
            'position',
            'width',
            'height',
            'min-height',
            'max-height',
            'margin'
        ].forEach(
            property => {
                removeV6Property(
                    soulNote,
                    property
                );

                removeV6Property(
                    gamepad,
                    property
                );
            }
        );

        delete controller.dataset
            .carryPortraitV6Geometry;
    }

function syncPortraitV6Geometry(
            active
        ) {
            const controller =
                byId(
                    'campfireCarryFlameController'
                );

            if (!controller) {
                return;
            }

            if (!mobileLayout()) {
                clearPortraitV6Geometry();
                return;
            }

            if (!active) {
                setV6Important(
                    controller,
                    'display',
                    'none'
                );

                delete controller.dataset
                    .carryPortraitV6Geometry;

                return;
            }

            const mount =
                byId(
                    'campfireCarryPortraitMount'
                );

            const viewport =
                controller.querySelector(
                    '.carry-flame-viewport--controller'
                );

            const canvas =
                byId(
                    'campfireCarryFlameControllerCanvas'
                );

            const header =
                controller.querySelector(
                    '.carry-flame-controller__header'
                );

            const soulNote =
                byId(
                    'campfireCarryFlameSoulNote'
                );

            const gamepad =
                controller.querySelector(
                    '.carry-flame-gamepad'
                );

            const quickSignals =
                controller.querySelector(
                    '.carry-flame-quick-signals'
                );

            const memberControls =
                byId(
                    'campfireChallengeMemberControls'
                );

            if (
                !mount ||
                !viewport ||
                !canvas ||
                !header ||
                !gamepad
            ) {
                return;
            }

            const screenWidth =
                Math.max(
                    300,
                    Number(
                        root.innerWidth ||
                        document.documentElement
                            .clientWidth ||
                        360
                    )
                );

            const mountWidth =
                Math.max(
                    300,
                    Number(
                        mount.getBoundingClientRect()
                            .width ||
                        screenWidth
                    )
                );

            /*
             * V14:
             * width remains almost edge-to-edge.
             */
            const gameWidth =
                Math.max(
                    292,
                    Math.min(
                        mountWidth - 6,
                        screenWidth - 6
                    )
                );

            const visualHeight =
                Math.max(
                    0,
                    Math.floor(
                        (
                            root.visualViewport &&
                            root.visualViewport.height
                        ) ||
                        root.innerHeight ||
                        document.documentElement
                            .clientHeight ||
                        0
                    )
                );

            const controllerTop =
                Math.max(
                    0,
                    Math.floor(
                        controller
                            .getBoundingClientRect()
                            .top || 0
                    )
                );

            const afterGameHeight =
                outerHeight(
                    gamepad
                ) +
                outerHeight(
                    quickSignals
                ) +
                outerHeight(
                    memberControls
                ) +
                18;

            /*
             * Mission Note is inside header in V14,
             * so header height already includes it.
             */
            const fixedHeight =
                outerHeight(
                    header
                ) +
                afterGameHeight;

            let gameHeight =
                Math.floor(
                    visualHeight -
                    controllerTop -
                    fixedHeight
                );

            if (
                !Number.isFinite(
                    gameHeight
                )
            ) {
                gameHeight =
                    gameWidth;
            }

            /*
             * Only game HEIGHT yields on short phones.
             * Width / header / note / controls / footer remain.
             */
            gameHeight =
                Math.max(
                    180,
                    Math.min(
                        gameWidth,
                        gameHeight
                    )
                );

            const widthPx =
                `${Math.round(
                    gameWidth
                )}px`;

            const heightPx =
                `${Math.round(
                    gameHeight
                )}px`;

            setV6Important(
                mount,
                'display',
                'block'
            );

            setV6Important(
                mount,
                'position',
                'relative'
            );

            setV6Important(
                mount,
                'width',
                '100%'
            );

            setV6Important(
                mount,
                'height',
                'auto'
            );

            setV6Important(
                mount,
                'min-height',
                '0px'
            );

            setV6Important(
                mount,
                'max-height',
                'none'
            );

            setV6Important(
                mount,
                'overflow',
                'visible'
            );

            setV6Important(
                controller,
                'display',
                'grid'
            );

            setV6Important(
                controller,
                'grid-template-rows',
                'auto auto auto auto'
            );

            setV6Important(
                controller,
                'align-content',
                'start'
            );

            setV6Important(
                controller,
                'width',
                '100%'
            );

            setV6Important(
                controller,
                'height',
                'auto'
            );

            setV6Important(
                controller,
                'min-height',
                '0px'
            );

            setV6Important(
                controller,
                'max-height',
                'none'
            );

            setV6Important(
                controller,
                'overflow',
                'visible'
            );

            setV6Important(
                viewport,
                'display',
                'block'
            );

            setV6Important(
                viewport,
                'position',
                'relative'
            );

            setV6Important(
                viewport,
                'width',
                widthPx
            );

            setV6Important(
                viewport,
                'max-width',
                'none'
            );

            setV6Important(
                viewport,
                'height',
                heightPx
            );

            setV6Important(
                viewport,
                'min-height',
                '180px'
            );

            setV6Important(
                viewport,
                'max-height',
                heightPx
            );

            setV6Important(
                viewport,
                'aspect-ratio',
                'auto'
            );

            setV6Important(
                viewport,
                'margin',
                '4px auto 0'
            );

            setV6Important(
                viewport,
                'overflow',
                'hidden'
            );

            setV6Important(
                viewport,
                'flex',
                'none'
            );

            setV6Important(
                canvas,
                'display',
                'block'
            );

            setV6Important(
                canvas,
                'position',
                'absolute'
            );

            setV6Important(
                canvas,
                'inset',
                '0px'
            );

            setV6Important(
                canvas,
                'width',
                '100%'
            );

            setV6Important(
                canvas,
                'height',
                '100%'
            );

            setV6Important(
                canvas,
                'min-width',
                '0px'
            );

            setV6Important(
                canvas,
                'min-height',
                '0px'
            );

            setV6Important(
                canvas,
                'max-width',
                'none'
            );

            setV6Important(
                canvas,
                'max-height',
                'none'
            );

            setV6Important(
                canvas,
                'margin',
                '0px'
            );

            setV6Important(
                canvas,
                'padding',
                '0px'
            );

            if (soulNote) {
                setV6Important(
                    soulNote,
                    'display',
                    'grid'
                );

                setV6Important(
                    soulNote,
                    'position',
                    'relative'
                );

                setV6Important(
                    soulNote,
                    'width',
                    '100%'
                );

                setV6Important(
                    soulNote,
                    'height',
                    'auto'
                );

                setV6Important(
                    soulNote,
                    'min-height',
                    '0px'
                );

                setV6Important(
                    soulNote,
                    'max-height',
                    'none'
                );

                setV6Important(
                    soulNote,
                    'margin',
                    '4px 0 0'
                );
            }

            setV6Important(
                gamepad,
                'display',
                'grid'
            );

            setV6Important(
                gamepad,
                'position',
                'relative'
            );

            setV6Important(
                gamepad,
                'width',
                widthPx
            );

            setV6Important(
                gamepad,
                'height',
                'auto'
            );

            setV6Important(
                gamepad,
                'min-height',
                '0px'
            );

            setV6Important(
                gamepad,
                'max-height',
                'none'
            );

            setV6Important(
                gamepad,
                'margin',
                '4px auto 0'
            );

            setV6Important(
                gamepad,
                'bottom',
                'auto'
            );

            if (quickSignals) {
                setV6Important(
                    quickSignals,
                    'position',
                    'relative'
                );

                setV6Important(
                    quickSignals,
                    'width',
                    widthPx
                );

                setV6Important(
                    quickSignals,
                    'height',
                    'auto'
                );

                setV6Important(
                    quickSignals,
                    'margin',
                    '4px auto 0'
                );
            }

            const geometryKey =
                `${widthPx}x${heightPx}:v14`;

            if (
                controller.dataset
                    .carryPortraitV6Geometry !==
                    geometryKey
            ) {
                controller.dataset
                    .carryPortraitV6Geometry =
                    geometryKey;

                root.requestAnimationFrame(
                    () => {
                        root.dispatchEvent(
                            new Event(
                                'resize'
                            )
                        );
                    }
                );
            }
        }

    function syncControllerStateLocation() {
        syncControllerPlacement();

        const slotText =
            controllerSlotText();

        const hasUsableController =
            controllerGameplayReady();

        syncPortraitV6Geometry(
            hasUsableController
        );

        document.body
            .classList.toggle(
                'carry-portrait-has-controller',
                hasUsableController
            );

        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        const campfire =
            byId(
                'campfireChallengeMyCampfire'
            );

        if (
            !memberControls ||
            !campfire
        ) {
            return;
        }

        let badges =
            byId(
                'campfirePortraitMemberBadges'
            );

        if (!badges) {
            badges =
                document.createElement(
                    'span'
                );

            badges.id =
                'campfirePortraitMemberBadges';

            badges.className =
                'carry-portrait-member-badges';

            const live =
                document.createElement(
                    'span'
                );

            live.id =
                'campfirePortraitLiveBadge';

            live.className =
                'carry-portrait-live-badge';

            live.textContent =
                'Live';

            const controller =
                document.createElement(
                    'span'
                );

            controller.id =
                'campfirePortraitControllerBadge';

            controller.className =
                'carry-portrait-controller-badge';

            badges.append(
                live,
                controller
            );

            memberControls.appendChild(
                    badges
                );
        }

        const controllerBadge =
            byId(
                'campfirePortraitControllerBadge'
            );

        if (controllerBadge) {
                controllerBadge.textContent =
                    slotText;

                controllerBadge.hidden =
                    !slotText;

                if (slotText) {
                    controllerBadge.style
                        .setProperty(
                            'display',
                            'inline',
                            'important'
                        );
                }
            }

            const liveBadge =
                byId(
                    'campfirePortraitLiveBadge'
                );

            if (liveBadge) {
                liveBadge.textContent =
                    'Live';

                liveBadge.hidden =
                    !slotText;

                if (slotText) {
                    liveBadge.style
                        .setProperty(
                            'display',
                            'inline',
                            'important'
                        );
                }
            }

            badges.hidden =
                !slotText;

            if (slotText) {
                /*
                 * V15 footer contract:
                 * render as ONE visual status:
                 *
                 * Live Controller · Slot N
                 *
                 * Existing child IDs are preserved for compatibility.
                 */
                badges.classList.add(
                    'carry-portrait-v15-controller-status'
                );

                badges.setAttribute(
                    'aria-label',
                    `Live ${slotText}`
                );

                badges.style.setProperty(
                    'display',
                    'inline-flex',
                    'important'
                );

                badges.style.setProperty(
                    'visibility',
                    'visible',
                    'important'
                );

                badges.style.setProperty(
                    'overflow',
                    'visible',
                    'important'
                );

                badges.style.setProperty(
                    'white-space',
                    'nowrap',
                    'important'
                );
            }
    }

    function syncGamePrompt() {
        const prompt =
            byId(
                'campfireCarryFlamePrompt'
            );

        if (prompt) {
            /*
             * Keep its text in the DOM because the Mission
             * Note uses the authoritative prompt as its copy,
             * but do not render it over the game world.
             */
            prompt.hidden =
                true;
        }
    }

    function syncControls() {
        const controller =
            byId(
                'campfireCarryFlameController'
            );

        if (!controller) {
            return;
        }

        controller.classList.add(
            'carry-portrait-target-layout'
        );

        const gamepad =
            controller.querySelector(
                '.carry-flame-gamepad'
            );

        const dpad =
            controller.querySelector(
                '.carry-flame-dpad'
            );

        const actions =
            controller.querySelector(
                '.carry-flame-action-pad'
            );

        const jump =
            byId(
                'campfireCarryFlameJump'
            );

        if (
            !gamepad ||
            !actions ||
            !jump
        ) {
            return;
        }

        if (mobileLayout()) {
            /*
             * Do not clone/recreate Jump.
             * Move the existing node so its original pointer
             * listeners remain exactly the same.
             */
            if (
                actions.parentElement !==
                gamepad
            ) {
                if (
                    dpad &&
                    dpad.parentElement ===
                    gamepad
                ) {
                    dpad.insertAdjacentElement(
                        'afterend',
                        actions
                    );
                } else {
                    gamepad.append(
                        actions
                    );
                }
            }

            if (
                jump.parentElement !==
                gamepad
            ) {
                actions.insertAdjacentElement(
                    'afterend',
                    jump
                );
            }

            if (
                jump.previousElementSibling !==
                actions
            ) {
                actions.insertAdjacentElement(
                    'afterend',
                    jump
                );
            }
        } else {
            /*
             * Restore the original desktop DOM hierarchy.
             */
            if (
                jump.parentElement !==
                actions
            ) {
                actions.insertBefore(
                    jump,
                    actions.firstChild
                );
            }
        }
    }

    function syncQuickSignals() {
        const controller =
            byId(
                'campfireCarryFlameController'
            );

        if (!controller) {
            return;
        }

        const signals =
            controller.querySelector(
                '.carry-flame-quick-signals'
            );

        if (!signals) {
            return;
        }

        const visibleButton =
            Array
                .from(
                    signals.querySelectorAll(
                        'button'
                    )
                )
                .some(
                    button =>
                        !button.hidden
                );

        signals.classList.toggle(
            'carry-portrait-no-signals',
            !visibleButton
        );
    }

    function sync() {
        queued =
            false;

        syncControllerStateLocation();
        syncGamePrompt();
        syncControls();
        syncQuickSignals();
    }

    function schedule() {
        if (queued) {
            return;
        }

        queued =
            true;

        if (
            typeof root
                .requestAnimationFrame ===
            'function'
        ) {
            root.requestAnimationFrame(
                sync
            );
        } else {
            root.setTimeout(
                sync,
                0
            );
        }
    }

    function boot() {
        sync();

        const observer =
            new MutationObserver(
                schedule
            );

        observer.observe(
            document.body,
            {
                childList: true,
                subtree: true,
                characterData: true,
                attributes: true,
                attributeFilter: [
                    'hidden',
                    'class'
                ]
            }
        );

        root.addEventListener(
            'resize',
            schedule,
            {
                passive: true
            }
        );
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);
/* =========================================================
   CARRY PORTRAIT REAL-PHONE FOLLOW-UP V3
   - brighten Carry host card title/reset controls
   - fit square controller stack to actual phone viewport
   ========================================================= */
(function () {
    if (window.__carryPortraitRealPhoneV3Initialized) {
        return;
    }

    window.__carryPortraitRealPhoneV3Initialized = true;

    const TITLE_RE = /carry the flame/i;
    const RESET_RE = /reset team stage|retry stage|reset stage/i;
    const HOST_SCOPE_SELECTORS = [
        '#campfireChallengeHostControls',
        '#campfireChallengeHostConsole',
        '.campfire-challenge-host-controls',
        '.campfire-challenge-host-console',
        '.campfire-challenge-live-board',
        '.campfire-challenge-manager-board',
        '.campfire-challenge-immersive-shell'
    ];

    function outerHeight(node) {
        if (!node) {
            return 0;
        }

        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();

        return rect.height +
            parseFloat(style.marginTop || '0') +
            parseFloat(style.marginBottom || '0');
    }

    function queryHostScopes() {
        const scopes = [];

        HOST_SCOPE_SELECTORS.forEach((selector) => {
            document.querySelectorAll(selector).forEach((node) => {
                if (!scopes.includes(node)) {
                    scopes.push(node);
                }
            });
        });

        if (!scopes.length) {
            scopes.push(document);
        }

        return scopes;
    }

    function syncCarryHostContrastV3() {
        queryHostScopes().forEach((scope) => {
            scope.querySelectorAll('h1, h2, h3, h4, h5, strong, button, .button').forEach((node) => {
                const text = (node.textContent || '').trim();

                if (TITLE_RE.test(text)) {
                    node.classList.add('carry-host-contrast-title');
                }

                if (RESET_RE.test(text)) {
                    node.classList.add('carry-host-contrast-action');
                }
            });
        });
    }

    function syncCarryPortraitScreenFitV3() {
        const root = document.querySelector(
            '.carry-flame-controller.carry-portrait-target-layout'
        );

        if (!root) {
            return;
        }

        const isMobile = window.matchMedia('(max-width: 900px)').matches;

        if (!isMobile) {
            root.style.removeProperty('--carry-portrait-game-size');
            root.classList.remove('carry-portrait-screen-fit-tight');
            root.classList.remove('carry-portrait-screen-fit-compact');
            return;
        }

        const viewport = root.querySelector('.carry-flame-viewport--controller');
        const header = root.querySelector('.carry-flame-controller__header');
        const soulNote = root.querySelector('.carry-flame-soul-note');
        const gamepad = root.querySelector('.carry-flame-gamepad');
        const memberControls = document.querySelector('#campfireChallengeMemberControls');

        if (!viewport) {
            return;
        }

        const rootRect = root.getBoundingClientRect();
        const visualHeight = Math.floor(
            (window.visualViewport && window.visualViewport.height) ||
            window.innerHeight ||
            document.documentElement.clientHeight ||
            0
        );

        const widthLimit = Math.max(
            240,
            Math.min(
                root.clientWidth || viewport.clientWidth || window.innerWidth,
                window.innerWidth - 18
            )
        );

        const reservedHeight =
            outerHeight(header) +
            outerHeight(soulNote) +
            outerHeight(gamepad) +
            outerHeight(memberControls) +
            48;

        let availableHeight = Math.floor(
            visualHeight - Math.max(rootRect.top, 0) - reservedHeight
        );

        if (!Number.isFinite(availableHeight) || availableHeight <= 0) {
            availableHeight = widthLimit;
        }

        const gameSize = Math.max(
            240,
            Math.min(widthLimit, availableHeight)
        );

        root.style.setProperty(
            '--carry-portrait-game-size',
            `${Math.round(gameSize)}px`
        );

        root.classList.toggle(
            'carry-portrait-screen-fit-tight',
            gameSize < 320
        );

        root.classList.toggle(
            'carry-portrait-screen-fit-compact',
            gameSize < 286
        );
    }

    let rafId = 0;

    function requestCarryPortraitV3Refresh() {
        if (rafId) {
            cancelAnimationFrame(rafId);
        }

        rafId = requestAnimationFrame(() => {
            rafId = 0;
            syncCarryHostContrastV3();
            syncCarryPortraitScreenFitV3();
        });
    }

    const observer = new MutationObserver(() => {
        requestCarryPortraitV3Refresh();
    });

    if (document.body) {
        /*
         * Watch structural rendering only.
         *
         * V3 itself updates classes and inline sizing, so observing
         * attributes here could make our own presentation changes
         * schedule another refresh. Child-list observation is enough
         * for dynamically rendered Carry / host elements.
         */
        observer.observe(document.body, {
            subtree: true,
            childList: true
        });
    }

    window.addEventListener('load', requestCarryPortraitV3Refresh);
    window.addEventListener('resize', requestCarryPortraitV3Refresh, { passive: true });
    window.addEventListener('orientationchange', requestCarryPortraitV3Refresh);
    window.addEventListener('pageshow', requestCarryPortraitV3Refresh);
    document.addEventListener('visibilitychange', requestCarryPortraitV3Refresh);

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', requestCarryPortraitV3Refresh, { passive: true });
        window.visualViewport.addEventListener('scroll', requestCarryPortraitV3Refresh, { passive: true });
    }

    [0, 80, 220, 500, 900].forEach((delay) => {
        window.setTimeout(requestCarryPortraitV3Refresh, delay);
    });

    requestCarryPortraitV3Refresh();
}());

/* =========================================================
 * CARRY PORTRAIT V5 — MEMBER IDENTITY PRESENTATION
 *
 * Presentation only.
 *
 * Core Carry runtime keeps its original internal text:
 *   YOU · K3 · Pathfinder + Anchor
 *
 * V5 does NOT rewrite that authoritative source. Instead it
 * hides it visually when an assignment exists and presents:
 *
 *   Jeremiah
 *   Pathfinder
 *   Anchor
 *
 * The original node remains in the DOM for runtime updates,
 * controller ownership logic, and diagnostics.
 * ========================================================= */
(function carryPortraitMemberIdentityV5(root) {
    'use strict';

    const document =
        root.document;

    if (
        !document ||
        root.__carryPortraitMemberIdentityV5
    ) {
        return;
    }

    root.__carryPortraitMemberIdentityV5 =
        true;

    let queued =
        false;

    function byId(id) {
        return document.getElementById(
            id
        );
    }

    function profileFirstName() {
        const profile =
            byId(
                'myProfileName'
            );

        const name =
            String(
                profile &&
                profile.textContent
                    ? profile.textContent
                    : ''
            ).trim();

        if (
            !name ||
            name ===
                'Community Member'
        ) {
            return '';
        }

        return (
            name
                .split(/\s+/)
                .filter(Boolean)[0] ||
            ''
        );
    }

    function parseOwnedRoleText(value) {
        const raw =
            String(
                value ||
                ''
            ).trim();

        const match =
            raw.match(
                /^YOU\s*·\s*K\d+\s*·\s*(.+)$/i
            );

        if (!match) {
            return null;
        }

        let tail =
            String(
                match[1] ||
                ''
            ).trim();

        const bearer =
            /🔥\s*FLAME\s+BEARER/i
                .test(
                    tail
                );

        tail =
            tail
                .replace(
                    /\s*·\s*🔥\s*FLAME\s+BEARER\s*\(carrying\)\s*$/i,
                    ''
                )
                .trim();

        const roles =
            tail
                .split(/\s*\+\s*/)
                .map(
                    item =>
                        item.trim()
                )
                .filter(
                    item =>
                        item &&
                        !/^ROLE PENDING$/i
                            .test(
                                item
                            )
                );

        return {
            roles,
            bearer
        };
    }

    function ensurePresentation(identity) {
        let copy =
            byId(
                'campfireCarryPortraitIdentity'
            );

        if (
            copy &&
            copy.parentElement !==
                identity
        ) {
            copy.remove();
            copy = null;
        }

        if (!copy) {
            copy =
                document.createElement(
                    'span'
                );

            copy.id =
                'campfireCarryPortraitIdentity';

            copy.className =
                'carry-portrait-player-copy';

            const name =
                document.createElement(
                    'strong'
                );

            name.id =
                'campfireCarryPortraitFirstName';

            name.className =
                'carry-portrait-player-name';

            const roles =
                document.createElement(
                    'span'
                );

            roles.id =
                'campfireCarryPortraitRoles';

            roles.className =
                'carry-portrait-player-roles';

            const bearer =
                document.createElement(
                    'span'
                );

            bearer.id =
                'campfireCarryPortraitBearer';

            bearer.className =
                'carry-portrait-player-bearer';

            bearer.textContent =
                '🔥 Flame Bearer';

            bearer.hidden =
                true;

            copy.append(
                name,
                roles,
                bearer
            );

            identity.append(
                copy
            );
        }

        return copy;
    }

    function syncIdentity() {
        const role =
            byId(
                'campfireCarryFlameRole'
            );

        if (!role) {
            return;
        }

        const identity =
            role.closest(
                '.carry-flame-controller__identity'
            );

        if (!identity) {
            return;
        }

        const owned =
            parseOwnedRoleText(
                role.textContent
            );

        let copy =
            byId(
                'campfireCarryPortraitIdentity'
            );

        if (!owned) {
            if (
                role.hidden
            ) {
                role.hidden =
                    false;
            }

            if (copy) {
                copy.hidden =
                    true;
            }

            return;
        }

        copy =
            ensurePresentation(
                identity
            );

        copy.hidden =
            false;

        if (!role.hidden) {
            role.hidden =
                true;
        }

        const nameNode =
            byId(
                'campfireCarryPortraitFirstName'
            );

        const rolesNode =
            byId(
                'campfireCarryPortraitRoles'
            );

        const bearerNode =
            byId(
                'campfireCarryPortraitBearer'
            );

        const firstName =
            profileFirstName() ||
            'Keeper';

        if (
            nameNode &&
            nameNode.textContent !==
                firstName
        ) {
            nameNode.textContent =
                firstName;
        }

        if (rolesNode) {
            const signature =
                owned.roles.join(
                    '\u001f'
                );

            if (
                rolesNode.dataset.signature !==
                    signature
            ) {
                rolesNode.replaceChildren();

                owned.roles.forEach(
                    roleName => {
                        const line =
                            document.createElement(
                                'span'
                            );

                        line.className =
                            'carry-portrait-player-role';

                        line.textContent =
                            roleName;

                        rolesNode.append(
                            line
                        );
                    }
                );

                rolesNode.dataset.signature =
                    signature;
            }
        }

        if (bearerNode) {
            bearerNode.hidden =
                !owned.bearer;
        }
    }

    function schedule() {
        if (queued) {
            return;
        }

        queued =
            true;

        const run = () => {
            queued =
                false;
            syncIdentity();
        };

        if (
            typeof root.requestAnimationFrame ===
                'function'
        ) {
            root.requestAnimationFrame(
                run
            );
        } else {
            root.setTimeout(
                run,
                0
            );
        }
    }

    function boot() {
        syncIdentity();

        const observer =
            new MutationObserver(
                schedule
            );

        observer.observe(
            document.body,
            {
                subtree: true,
                childList: true,
                characterData: true
            }
        );

        root.addEventListener(
            'pageshow',
            schedule
        );
    }

    if (
        document.readyState ===
            'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);

/* =========================================================
 * CARRY PORTRAIT V7 — COMPACT MISSION META
 *
 * Core Carry runtime remains authoritative for:
 *   Campfire · stage · timer
 *
 * V7 only mirrors stage + timer beside Help.
 * ========================================================= */
(function carryPortraitMissionMetaV7(root) {
    'use strict';

    const document =
        root.document;

    if (
        !document ||
        root.__carryPortraitMissionMetaV7
    ) {
        return;
    }

    root.__carryPortraitMissionMetaV7 =
        true;

    let queued =
        false;

    let observedStatus =
        null;

    let statusObserver =
        null;

    function byId(id) {
        return document.getElementById(
            id
        );
    }

    function parseStatus(value) {
        const parts =
            String(
                value ||
                ''
            )
                .split('·')
                .map(
                    item =>
                        item.trim()
                )
                .filter(Boolean);

        if (parts.length >= 3) {
            return {
                title:
                    parts
                        .slice(
                            1,
                            -1
                        )
                        .join(
                            ' · '
                        ),

                timer:
                    parts[
                        parts.length - 1
                    ]
            };
        }

        return {
            title: '',
            timer: ''
        };
    }

    function ensureMeta(
        header,
        help
    ) {
        let meta =
            byId(
                'campfireCarryPortraitMissionMeta'
            );

        if (
            meta &&
            meta.parentElement !==
                header
        ) {
            meta.remove();
            meta = null;
        }

        if (!meta) {
            meta =
                document.createElement(
                    'span'
                );

            meta.id =
                'campfireCarryPortraitMissionMeta';

            meta.className =
                'carry-portrait-mission-meta';

            const title =
                document.createElement(
                    'strong'
                );

            title.id =
                'campfireCarryPortraitStageTitle';

            title.className =
                'carry-portrait-stage-title';

            const timer =
                document.createElement(
                    'span'
                );

            timer.id =
                'campfireCarryPortraitStageTimer';

            timer.className =
                'carry-portrait-stage-timer';

            meta.append(
                title,
                timer
            );

            if (
                help &&
                help.parentElement ===
                    header
            ) {
                header.insertBefore(
                    meta,
                    help
                );
            } else {
                header.append(
                    meta
                );
            }
        }

        return meta;
    }

    function sync() {
        const status =
            byId(
                'campfireCarryFlameControllerStatus'
            );

        if (!status) {
            return;
        }

        const header =
            status.closest(
                '.carry-flame-controller__header'
            );

        if (!header) {
            return;
        }

        const help =
            byId(
                'campfireCarryFlameRoleHelpButton'
            );

        const meta =
            ensureMeta(
                header,
                help
            );

        const title =
            byId(
                'campfireCarryPortraitStageTitle'
            );

        const timer =
            byId(
                'campfireCarryPortraitStageTimer'
            );

        const parsed =
            parseStatus(
                status.textContent
            );

        if (
            title &&
            title.textContent !==
                parsed.title
        ) {
            title.textContent =
                parsed.title;
        }

        if (
            timer &&
            timer.textContent !==
                parsed.timer
        ) {
            timer.textContent =
                parsed.timer;
        }

        meta.hidden =
            !(
                parsed.title ||
                parsed.timer
            );

        if (
            observedStatus !==
                status
        ) {
            if (statusObserver) {
                statusObserver.disconnect();
            }

            observedStatus =
                status;

            statusObserver =
                new MutationObserver(
                    schedule
                );

            statusObserver.observe(
                status,
                {
                    childList: true,
                    subtree: true,
                    characterData: true
                }
            );
        }
    }

    function schedule() {
        if (queued) {
            return;
        }

        queued =
            true;

        const run = () => {
            queued =
                false;
            sync();
        };

        if (
            typeof root.requestAnimationFrame ===
                'function'
        ) {
            root.requestAnimationFrame(
                run
            );
        } else {
            root.setTimeout(
                run,
                0
            );
        }
    }

    function boot() {
        sync();

        const observer =
            new MutationObserver(
                schedule
            );

        observer.observe(
            document.body,
            {
                subtree: true,
                childList: true
            }
        );

        root.addEventListener(
            'pageshow',
            schedule
        );
    }

    if (
        document.readyState ===
            'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);

// CARRY PORTRAIT V8 — TIGHTER FOOTER + MINIMAL SIDE GUTTERS

/* =========================================================
 * CARRY PORTRAIT V9 — FINAL REAL-DEVICE LAYOUT
 *
 * Presentation-only footer placement.
 * Existing controller and badge nodes are MOVED, never cloned.
 * ========================================================= */
(function carryPortraitV9FinalLayout(root) {
    'use strict';

    const document =
        root.document;

    if (!document) {
        return;
    }

    let queued =
        false;

    function byId(id) {
        return document.getElementById(
            id
        );
    }

    function mobileLayout() {
        return !(
            root.matchMedia &&
            root.matchMedia(
                '(min-width: 901px)'
            ).matches
        );
    }

function syncFooterBadges() {
        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        const badges =
            byId(
                'campfirePortraitMemberBadges'
            );

        if (
            !memberControls ||
            !badges
        ) {
            return;
        }

        if (
            badges.parentElement !==
                memberControls
        ) {
            memberControls.appendChild(
                badges
            );
        }
    }

    function sync() {
        queued = false;
        syncFooterBadges();
    }

    function schedule() {
        if (queued) {
            return;
        }

        queued = true;

        if (
            typeof root.requestAnimationFrame ===
            'function'
        ) {
            root.requestAnimationFrame(
                sync
            );
        } else {
            root.setTimeout(
                sync,
                0
            );
        }
    }

    function boot() {
        sync();

        const observer =
            new MutationObserver(
                schedule
            );

        observer.observe(
            document.body,
            {
                childList: true,
                subtree: true
            }
        );

        root.addEventListener(
            'resize',
            schedule,
            {
                passive: true
            }
        );
    }

    if (
        document.readyState ===
        'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);

/* =========================================================
 * CARRY PORTRAIT V10 — STRICT DREAM LAYOUT
 *
 * Screenshot-2 is authoritative.
 *
 * MOBILE REAL DOM:
 *
 *   Header
 *   Mission Note
 *   Game
 *   Controls
 *   Quick Signals
 *
 * Member footer:
 *
 *   Campfire identity        Ready | Leave Lobby
 *   Join status              Live · Controller · Slot N
 *
 * Smaller screens reduce ONLY game viewport height.
 * Existing real nodes/listeners are moved, NEVER cloned.
 * ========================================================= */
(function carryPortraitV10DreamLayout(root) {
    'use strict';

    const document =
        root.document;

    if (
        !document ||
        root.__carryPortraitV10DreamLayout
    ) {
        return;
    }

    root.__carryPortraitV10DreamLayout =
        true;

    let queued =
        false;

    let geometryQueued =
        false;

    function byId(id) {
        return document.getElementById(
            id
        );
    }

    function mobileLayout() {
        return !(
            root.matchMedia &&
            root.matchMedia(
                '(min-width: 901px)'
            ).matches
        );
    }

    function controllerActive() {
        return Boolean(
            document.body &&
            document.body.classList.contains(
                'carry-portrait-has-controller'
            )
        );
    }

function moveRealLayoutNodes() {
        function setImportant(
            node,
            property,
            value
        ) {
            if (!node) {
                return;
            }

            if (
                node.style.getPropertyValue(
                    property
                ) === value &&
                node.style.getPropertyPriority(
                    property
                ) === 'important'
            ) {
                return;
            }

            node.style.setProperty(
                property,
                value,
                'important'
            );
        }

        const controller =
            byId(
                'campfireCarryFlameController'
            );

        if (controller) {
            const header =
                controller.querySelector(
                    '.carry-flame-controller__header'
                );

            const note =
                byId(
                    'campfireCarryFlameSoulNote'
                );

            const viewport =
                controller.querySelector(
                    '.carry-flame-viewport--controller'
                );

            const gamepad =
                controller.querySelector(
                    '.carry-flame-gamepad'
                );

            const signals =
                controller.querySelector(
                    '.carry-flame-quick-signals'
                );

            controller.classList.add(
                'carry-portrait-v13-final-layout'
            );

            controller.classList.add(
                'carry-portrait-v14-final-layout'
            );

            /*
             * Mission Note belongs INSIDE header.
             */
            if (
                header &&
                note &&
                (
                    note.parentElement !== header ||
                    note !== header.lastElementChild
                )
            ) {
                header.appendChild(
                    note
                );
            }

            /*
             * Only four top-level controller rows remain.
             * Existing real DOM nodes are moved, never cloned.
             */
            if (
                header &&
                viewport &&
                gamepad &&
                signals
            ) {
                const correct =
                    controller.children[0] === header &&
                    controller.children[1] === viewport &&
                    controller.children[2] === gamepad &&
                    controller.children[3] === signals;

                if (!correct) {
                    controller.append(
                        header,
                        viewport,
                        gamepad,
                        signals
                    );
                }
            }

            setImportant(
                controller,
                'display',
                'grid'
            );

            setImportant(
                controller,
                'grid-template-columns',
                'minmax(0, 1fr)'
            );

            setImportant(
                controller,
                'grid-template-rows',
                'auto auto auto auto'
            );

            setImportant(
                controller,
                'align-content',
                'start'
            );

            [
                [header, '1'],
                [viewport, '2'],
                [gamepad, '3'],
                [signals, '4']
            ].forEach(
                ([node, order]) => {
                    setImportant(
                        node,
                        'order',
                        order
                    );
                }
            );
        }

        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        const campfire =
            byId(
                'campfireChallengeMyCampfire'
            );

        const joinStatus =
            byId(
                'campfireChallengeJoinStatus'
            );

        const badges =
            byId(
                'campfirePortraitMemberBadges'
            );

        if (
            !memberControls ||
            !campfire
        ) {
            return;
        }

        const identity =
            campfire.parentElement;

        const actions =
            memberControls.querySelector(
                '.campfire-challenge-member-actions'
            );

        const ready =
            byId(
                'campfireChallengeReady'
            );

        const leave =
            byId(
                'campfireChallengeLeave'
            );

        memberControls.classList.add(
            'carry-portrait-v13-footer'
        );

        memberControls.classList.add(
            'carry-portrait-v14-footer'
        );

        if (
            joinStatus &&
            joinStatus.parentElement !==
                memberControls
        ) {
            memberControls.appendChild(
                joinStatus
            );
        }

        if (
            badges &&
            badges.parentElement !==
                memberControls
        ) {
            memberControls.appendChild(
                badges
            );
        }

        /*
         * Screenshot-2 footer contract:
         *
         * identity       actions
         * status         badges
         */
        setImportant(
            memberControls,
            'position',
            'relative'
        );

        setImportant(
            memberControls,
            'display',
            'grid'
        );

        setImportant(
            memberControls,
            'grid-template-columns',
            'minmax(0, 1fr) max-content'
        );

        setImportant(
            memberControls,
            'grid-template-rows',
            'auto auto'
        );

        setImportant(
            memberControls,
            'grid-template-areas',
            '"identity actions" "status badges"'
        );

        setImportant(
            memberControls,
            'align-items',
            'center'
        );

        setImportant(
            memberControls,
            'column-gap',
            '8px'
        );

        setImportant(
            memberControls,
            'row-gap',
            '1px'
        );

        setImportant(
            memberControls,
            'width',
            'calc(100% - 6px)'
        );

        setImportant(
            memberControls,
            'height',
            'auto'
        );

        setImportant(
            memberControls,
            'min-height',
            '0px'
        );

        setImportant(
            memberControls,
            'max-height',
            'none'
        );

        setImportant(
            memberControls,
            'margin',
            '2px 3px 4px'
        );

        setImportant(
            memberControls,
            'padding',
            '4px 8px 5px'
        );

        setImportant(
            memberControls,
            'overflow',
            'visible'
        );

        setImportant(
            memberControls,
            'transform',
            'none'
        );

        setImportant(
            memberControls,
            'box-sizing',
            'border-box'
        );

        setImportant(
            memberControls,
            'z-index',
            '3'
        );

        if (
            identity &&
            identity !== memberControls
        ) {
            setImportant(
                identity,
                'grid-area',
                'identity'
            );

            setImportant(
                identity,
                'justify-self',
                'start'
            );

            setImportant(
                identity,
                'align-self',
                'center'
            );

            setImportant(
                identity,
                'min-width',
                '0'
            );

            setImportant(
                identity,
                'margin',
                '0'
            );

            setImportant(
                identity,
                'padding',
                '0'
            );

            setImportant(
                identity,
                'text-align',
                'left'
            );
        }

        setImportant(
            campfire,
            'display',
            'block'
        );

        setImportant(
            campfire,
            'text-align',
            'left'
        );

        if (actions) {
            setImportant(
                actions,
                'grid-area',
                'actions'
            );

            setImportant(
                actions,
                'display',
                'flex'
            );

            setImportant(
                actions,
                'flex-flow',
                'row nowrap'
            );

            setImportant(
                actions,
                'justify-content',
                'flex-end'
            );

            setImportant(
                actions,
                'align-items',
                'center'
            );

            setImportant(
                actions,
                'justify-self',
                'end'
            );

            setImportant(
                actions,
                'gap',
                '5px'
            );

            setImportant(
                actions,
                'width',
                'auto'
            );

            setImportant(
                actions,
                'margin',
                '0'
            );
        }

        [ready, leave].forEach(
            button => {
                if (!button) {
                    return;
                }

                setImportant(
                    button,
                    'display',
                    'inline-flex'
                );

                setImportant(
                    button,
                    'width',
                    'auto'
                );

                setImportant(
                    button,
                    'min-width',
                    '0'
                );

                setImportant(
                    button,
                    'white-space',
                    'nowrap'
                );

                setImportant(
                    button,
                    'margin',
                    '0'
                );
            }
        );

        if (joinStatus) {
            setImportant(
                joinStatus,
                'grid-area',
                'status'
            );

            setImportant(
                joinStatus,
                'position',
                'static'
            );

            setImportant(
                joinStatus,
                'justify-self',
                'start'
            );

            setImportant(
                joinStatus,
                'align-self',
                'start'
            );

            setImportant(
                joinStatus,
                'width',
                '100%'
            );

            setImportant(
                joinStatus,
                'margin',
                '0'
            );

            setImportant(
                joinStatus,
                'padding',
                '0'
            );

            setImportant(
                joinStatus,
                'white-space',
                'normal'
            );

            setImportant(
                joinStatus,
                'text-align',
                'left'
            );
        }

        if (badges) {
            setImportant(
                badges,
                'grid-area',
                'badges'
            );

            setImportant(
                badges,
                'display',
                'flex'
            );

            setImportant(
                badges,
                'flex-flow',
                'row nowrap'
            );

            setImportant(
                badges,
                'justify-content',
                'flex-end'
            );

            setImportant(
                badges,
                'align-items',
                'center'
            );

            setImportant(
                badges,
                'justify-self',
                'end'
            );

            setImportant(
                badges,
                'align-self',
                'start'
            );

            setImportant(
                badges,
                'width',
                'auto'
            );

            setImportant(
                badges,
                'margin',
                '0'
            );

            setImportant(
                badges,
                'white-space',
                'nowrap'
            );
        }

        memberControls.dataset
            .carryFinalLayout =
            'v14';
    }

    function nodeHeight(node) {
        if (
            !node ||
            node.hidden
        ) {
            return 0;
        }

        const rect =
            node.getBoundingClientRect();

        return Math.max(
            0,
            Number(
                rect.height ||
                node.offsetHeight ||
                0
            )
        );
    }

    function syncResponsiveGameHeight() {
        geometryQueued =
            false;

        if (
            !mobileLayout() ||
            !controllerActive()
        ) {
            return;
        }

        const controller =
            byId(
                'campfireCarryFlameController'
            );

        if (!controller) {
            return;
        }

        const viewport =
            controller.querySelector(
                '.carry-flame-viewport--controller'
            );

        const header =
            controller.querySelector(
                '.carry-flame-controller__header'
            );

        const note =
            byId(
                'campfireCarryFlameSoulNote'
            );

        const gamepad =
            controller.querySelector(
                '.carry-flame-gamepad'
            );

        const signals =
            controller.querySelector(
                '.carry-flame-quick-signals'
            );

        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        const toolbar =
            byId(
                'campfireChallengeImmersiveToolbar'
            );

        if (
            !viewport ||
            !header ||
            !gamepad
        ) {
            return;
        }

        const viewportRect =
            viewport.getBoundingClientRect();

        const gameWidth =
            Math.max(
                280,
                Number(
                    viewportRect.width ||
                    viewport.offsetWidth ||
                    320
                )
            );

        /*
         * visualViewport is preferred on iPhone Safari because
         * it represents the truly visible space above browser UI.
         */
        const screenHeight =
            Math.max(
                500,
                Number(
                    (
                        root.visualViewport &&
                        root.visualViewport.height
                    ) ||
                    root.innerHeight ||
                    document.documentElement
                        .clientHeight ||
                    720
                )
            );

        /*
         * Everything except the game keeps its natural height.
         * ONLY the game absorbs shorter phone heights.
         */
        const fixedHeight =
            nodeHeight(toolbar) +
            nodeHeight(header) +
            nodeHeight(note) +
            nodeHeight(gamepad) +
            nodeHeight(signals) +
            nodeHeight(memberControls);

        /*
         * Small buffer covers controller/card gaps and borders.
         */
        const availableHeight =
            Math.max(
                180,
                screenHeight -
                fixedHeight -
                22
            );

        /*
         * Screenshot-2 on a large iPhone is approximately
         * 0.92 × game width in height.
         */
        const idealHeight =
            gameWidth * 0.92;

        /*
         * On smaller devices, reduce ONLY this viewport.
         */
        const minimumHeight =
            Math.max(
                190,
                Math.min(
                    230,
                    gameWidth * 0.58
                )
            );

        const gameHeight =
            Math.round(
                Math.max(
                    minimumHeight,
                    Math.min(
                        idealHeight,
                        availableHeight
                    )
                )
            );

        const heightPx =
            `${gameHeight}px`;

        viewport.style.setProperty(
            'height',
            heightPx,
            'important'
        );

        viewport.style.setProperty(
            'min-height',
            '0px',
            'important'
        );

        viewport.style.setProperty(
            'max-height',
            'none',
            'important'
        );

        viewport.style.setProperty(
            'aspect-ratio',
            'auto',
            'important'
        );

        const geometryKey =
            `${Math.round(gameWidth)}x${gameHeight}`;

        if (
            controller.dataset
                .carryPortraitV10Geometry !==
            geometryKey
        ) {
            controller.dataset
                .carryPortraitV10Geometry =
                geometryKey;

            /*
             * Let the authoritative Carry renderer re-measure
             * the real canvas after the viewport height changed.
             */
            root.requestAnimationFrame(
                () => {
                    root.dispatchEvent(
                        new Event(
                            'resize'
                        )
                    );
                }
            );
        }
    }

    function scheduleGeometry() {
        if (geometryQueued) {
            return;
        }

        geometryQueued =
            true;

        if (
            typeof root.requestAnimationFrame ===
                'function'
        ) {
            root.requestAnimationFrame(
                syncResponsiveGameHeight
            );
        } else {
            root.setTimeout(
                syncResponsiveGameHeight,
                0
            );
        }
    }

    function sync() {
        queued =
            false;

        moveRealLayoutNodes();

        /*
         * Measure only after the DOM has been placed into its
         * final Screenshot-2 structure.
         */
        scheduleGeometry();
    }

    function schedule() {
        if (queued) {
            return;
        }

        queued =
            true;

        if (
            typeof root.requestAnimationFrame ===
                'function'
        ) {
            root.requestAnimationFrame(
                sync
            );
        } else {
            root.setTimeout(
                sync,
                0
            );
        }
    }

    function boot() {
        sync();

        const observer =
            new MutationObserver(
                schedule
            );

        observer.observe(
            document.body,
            {
                childList: true,
                subtree: true,
                characterData: true
            }
        );

        root.addEventListener(
            'resize',
            schedule,
            {
                passive: true
            }
        );

        if (root.visualViewport) {
            root.visualViewport
                .addEventListener(
                    'resize',
                    schedule,
                    {
                        passive: true
                    }
                );
        }

        root.addEventListener(
            'pageshow',
            schedule
        );
    }

    if (
        document.readyState ===
            'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
})(window);

/* =========================================================
 * CARRY PORTRAIT V15 — OPEN GAME VIEW TOUCH / SELECTION GUARD
 *
 * Applies to the WHOLE immersive game view.
 * It does not depend on temporary controller lease/UI classes.
 * ========================================================= */
(function carryPortraitLongPressGuardV14(root) {
    'use strict';

    const document =
        root.document;

    if (
        !document ||
        root.__carryPortraitLongPressGuardV14
    ) {
        return;
    }

    /*
     * Keep the V14 guard identity for historical compatibility,
     * while V15 strengthens its scope to the whole Open Game View.
     */
    root.__carryPortraitLongPressGuardV14 =
        true;

    root.__carryPortraitLongPressGuardV15 =
        true;

    const html =
        document.documentElement;

    function openGameViewActive() {
        return Boolean(
            document.body &&
            document.body.classList.contains(
                'campfire-challenge-immersive-active'
            )
        );
    }

    function clearSelection() {
        if (
            typeof root.getSelection !==
                'function'
        ) {
            return;
        }

        const selection =
            root.getSelection();

        if (
            selection &&
            selection.rangeCount
        ) {
            selection.removeAllRanges();
        }
    }

    function syncProtectionState() {
        const active =
            openGameViewActive();

        if (html) {
            html.classList.toggle(
                'carry-open-game-no-callout',
                active
            );
        }

        if (document.body) {
            document.body.classList.toggle(
                'carry-open-game-no-callout',
                active
            );
        }

        if (active) {
            clearSelection();
        }
    }

    function blockBrowserSelection(event) {
        if (
            !openGameViewActive()
        ) {
            return;
        }

        event.preventDefault();
        clearSelection();
    }

    [
        'contextmenu',
        'selectstart',
        'dragstart'
    ].forEach(eventName => {
        document.addEventListener(
            eventName,
            blockBrowserSelection,
            {
                capture: true,
                passive: false
            }
        );
    });

    /*
     * iOS may create a text range before showing its
     * Copy / Find Selection / Look Up bubble.
     * Clear that range immediately.
     */
    document.addEventListener(
        'selectionchange',
        () => {
            if (
                openGameViewActive()
            ) {
                clearSelection();
            }
        },
        true
    );

    /*
     * Do NOT prevent touchstart here:
     * game pointer/touch controls must remain functional.
     * We only clear any stale text selection.
     */
    document.addEventListener(
        'touchstart',
        () => {
            if (
                openGameViewActive()
            ) {
                clearSelection();
            }
        },
        {
            capture: true,
            passive: true
        }
    );

    const observer =
        new MutationObserver(
            syncProtectionState
        );

    function boot() {
        if (!document.body) {
            return;
        }

        syncProtectionState();

        observer.observe(
            document.body,
            {
                attributes: true,
                attributeFilter: [
                    'class'
                ]
            }
        );
    }

    if (
        document.readyState ===
            'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            boot,
            {
                once: true
            }
        );
    } else {
        boot();
    }
}(window));
