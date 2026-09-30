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
            byId('headerProfileAvatar');

        const label =
            byId('headerProfileFirstName');

        if (!button || !label) {
            return;
        }

        const firstName =
            firstNameFromProfile();

        if (
            label.textContent !==
            firstName
        ) {
            label.textContent =
                firstName;
        }

        label.hidden =
            !firstName;

        if (firstName) {
            button.setAttribute(
                'aria-label',
                `My Profile — ${firstName}`
            );

            button.setAttribute(
                'title',
                `My Profile — ${firstName}`
            );
        } else {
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
            document.querySelector(
                '.carry-flame-controller'
            );

        if (!controller) {
            return;
        }

        const viewport =
            controller.querySelector(
                '.carry-flame-viewport--controller'
            );

        if (!viewport) {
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

            viewport.insertAdjacentElement(
                'afterend',
                note
            );
        }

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

    function syncControllerPlacement() {
        const controller =
            byId(
                'campfireCarryFlameController'
            );

        const consoleNode =
            byId(
                'campfireChallengeControllerConsole'
            );

        const memberControls =
            byId(
                'campfireChallengeMemberControls'
            );

        if (
            !controller ||
            !consoleNode
        ) {
            return;
        }

        if (mobileLayout()) {
            const targetParent =
                memberControls &&
                memberControls.parentElement;

            if (!targetParent) {
                return;
            }

            if (
                controller.parentElement !==
                    targetParent ||
                controller.nextElementSibling !==
                    memberControls
            ) {
                targetParent.insertBefore(
                    controller,
                    memberControls
                );
            }

            return;
        }

        if (
            controller.parentElement !==
            consoleNode
        ) {
            consoleNode.appendChild(
                controller
            );
        }
    }

    function syncControllerStateLocation() {
        syncControllerPlacement();

        const slotText =
            controllerSlotText();

        const controllerState =
            byId(
                'campfireChallengeControllerState'
            );

        const hasUsableController =
            Boolean(
                mobileLayout() &&
                slotText &&
                controllerState &&
                controllerState
                    .classList
                    .contains(
                        'campfire-live-controller-state--active'
                    )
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

            campfire.insertAdjacentElement(
                'afterend',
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
        }

        const liveBadge =
            byId(
                'campfirePortraitLiveBadge'
            );

        if (liveBadge) {
            liveBadge.hidden =
                !slotText;
        }

        badges.hidden =
            !slotText;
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
