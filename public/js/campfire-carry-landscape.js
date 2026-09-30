(() => {
    'use strict';

    const STAGES = Object.freeze([
        ['Reach Together', 1],
        ['Open the Way', 2],
        ['Pass the Flame', 3],
        ['Bridge Builders', 4],
        ['Campfire Summit', 5],
        ['Across the Fire', 6],
        ['Shared Signals', 7],
        ['Trade the Light', 8],
        ['One Bridge', 9],
        ['One Fire', 10]
    ]);

    const state = {
        syncQueued: false,
        lastController: null
    };

    function isTouchDevice() {
        return (
            navigator.maxTouchPoints > 0 ||
            window.matchMedia('(pointer: coarse)').matches
        );
    }

    function isPhoneSized() {
        return Math.min(
            window.innerWidth || 0,
            window.innerHeight || 0
        ) <= 650;
    }

    function isPortrait() {
        return (
            window.matchMedia('(orientation: portrait)').matches ||
            window.innerHeight > window.innerWidth
        );
    }

    /*
     * Carry is mounted inside a single-page application.
     *
     * A controller may remain in the DOM after the member navigates
     * away from Games / Challenge. DOM presence alone therefore
     * MUST NOT activate landscape mode.
     */
    function isActuallyVisible(element) {
        if (!element || !element.isConnected) {
            return false;
        }

        if (
            element.hidden ||
            element.closest('[hidden]')
        ) {
            return false;
        }

        let node = element;

        while (
            node &&
            node.nodeType === 1
        ) {
            if (
                node.getAttribute &&
                node.getAttribute('aria-hidden') === 'true'
            ) {
                return false;
            }

            const style =
                window.getComputedStyle(node);

            if (
                style.display === 'none' ||
                style.visibility === 'hidden' ||
                style.contentVisibility === 'hidden'
            ) {
                return false;
            }

            node = node.parentElement;
        }

        if (
            element.getClientRects().length === 0
        ) {
            return false;
        }

        const rect =
            element.getBoundingClientRect();

        if (
            rect.width < 2 ||
            rect.height < 2
        ) {
            return false;
        }

        const viewportWidth =
            window.innerWidth ||
            document.documentElement.clientWidth ||
            0;

        const viewportHeight =
            window.innerHeight ||
            document.documentElement.clientHeight ||
            0;

        /*
         * A stale controller moved outside the SPA's active viewport
         * must not keep Carry landscape mode alive.
         */
        if (
            rect.right <= 0 ||
            rect.bottom <= 0 ||
            rect.left >= viewportWidth ||
            rect.top >= viewportHeight
        ) {
            return false;
        }

        return true;
    }

    function controllerSurface() {
        const controllers =
            document.querySelectorAll(
                '.carry-flame-controller'
            );

        for (const controller of controllers) {
            if (!isActuallyVisible(controller)) {
                continue;
            }

            const canvas =
                controller.querySelector(
                    '#campfireCarryFlameControllerCanvas'
                );

            if (
                !canvas ||
                !isActuallyVisible(canvas)
            ) {
                continue;
            }

            return controller;
        }

        return null;
    }

    function stageNumber(controller) {
        if (!controller) {
            return null;
        }

        const text =
            String(controller.textContent || '');

        for (const [title, number] of STAGES) {
            if (text.includes(title)) {
                return number;
            }
        }

        return null;
    }

    function ensurePortraitGate() {
        let gate =
            document.getElementById(
                'campfireCarryLandscapeGate'
            );

        if (gate) {
            return gate;
        }

        gate =
            document.createElement('div');

        gate.id =
            'campfireCarryLandscapeGate';

        gate.className =
            'carry-landscape-gate';

        gate.hidden = true;
        gate.setAttribute(
            'aria-hidden',
            'true'
        );

        gate.innerHTML = `
            <div
                class="carry-landscape-gate__card"
                role="dialog"
                aria-modal="true"
                aria-labelledby="campfireCarryLandscapeGateTitle"
            >
                <div
                    class="carry-landscape-gate__icon"
                    aria-hidden="true"
                >↻</div>

                <h2
                    id="campfireCarryLandscapeGateTitle"
                >
                    Rotate your phone
                </h2>

                <p>
                    Carry the Flame is designed for landscape play.
                    Turn your phone sideways for a larger game world
                    and easier controls.
                </p>

                <button
                    id="campfireCarryTryLandscape"
                    type="button"
                    class="carry-landscape-gate__button"
                >
                    Try Full Screen + Landscape
                </button>

                <small>
                    On iPhone, rotate the phone manually if
                    automatic landscape is unavailable.
                </small>
            </div>
        `;

        document.body.appendChild(gate);

        const button =
            document.getElementById(
                'campfireCarryTryLandscape'
            );

        button?.addEventListener(
            'click',
            async () => {
                const controller =
                    controllerSurface();

                /*
                 * Never request fullscreen from a stale or hidden
                 * controller.
                 */
                if (!controller) {
                    deactivateLandscapeExperience(
                        gate
                    );
                    return;
                }

                const fullscreenTarget =
                    controller.closest(
                        '[data-campfire-immersive]'
                    ) ||
                    controller;

                try {
                    if (
                        !document.fullscreenElement &&
                        typeof fullscreenTarget
                            .requestFullscreen === 'function'
                    ) {
                        await fullscreenTarget
                            .requestFullscreen({
                                navigationUI: 'hide'
                            });
                    }
                } catch (_) {
                    /*
                     * Full Screen is best-effort.
                     */
                }

                try {
                    if (
                        screen.orientation &&
                        typeof screen.orientation
                            .lock === 'function'
                    ) {
                        await screen.orientation
                            .lock('landscape');
                    }
                } catch (_) {
                    /*
                     * iPhone Safari commonly requires
                     * manual rotation.
                     */
                }

                queueSync();
            }
        );

        return gate;
    }

    function clearControllerClasses() {
        document
            .querySelectorAll(
                '.carry-flame-controller'
            )
            .forEach(controller => {
                controller.classList.remove(
                    'carry-landscape-active',
                    'carry-signals-hidden',
                    'carry-signals-enabled'
                );
            });
    }

    function deactivateLandscapeExperience(
        suppliedGate
    ) {
        const gate =
            suppliedGate ||
            document.getElementById(
                'campfireCarryLandscapeGate'
            );

        document.documentElement
            .classList
            .remove(
                'carry-landscape-session',
                'carry-needs-landscape'
            );

        if (gate) {
            gate.hidden = true;
            gate.setAttribute(
                'aria-hidden',
                'true'
            );
        }

        clearControllerClasses();

        state.lastController = null;
    }

    function applySignalsPolicy(
        controller,
        number
    ) {
        const signals =
            controller.querySelector(
                '.carry-flame-quick-signals'
            );

        controller.classList.remove(
            'carry-signals-hidden',
            'carry-signals-enabled'
        );

        if (!signals) {
            return;
        }

        const cooperative =
            Number(number) >= 6;

        controller.classList.add(
            cooperative
                ? 'carry-signals-enabled'
                : 'carry-signals-hidden'
        );

        signals.hidden = !cooperative;

        signals.setAttribute(
            'aria-hidden',
            cooperative
                ? 'false'
                : 'true'
        );

        if (cooperative) {
            signals.setAttribute(
                'aria-label',
                'Quick cooperation signals'
            );
        }
    }

    function syncLandscapeExperience() {
        state.syncQueued = false;

        const gate =
            ensurePortraitGate();

        const controller =
            controllerSurface();

        const sessionActive =
            Boolean(controller) &&
            isTouchDevice() &&
            isPhoneSized();

        /*
         * This cleanup path is the key SPA fix.
         *
         * The instant Carry is no longer genuinely visible,
         * every landscape-specific global state is removed.
         */
        if (!sessionActive) {
            deactivateLandscapeExperience(
                gate
            );
            return;
        }

        state.lastController =
            controller;

        document.documentElement
            .classList
            .add(
                'carry-landscape-session'
            );

        const number =
            stageNumber(controller);

        controller.dataset.carryStageNumber =
            number == null
                ? ''
                : String(number);

        applySignalsPolicy(
            controller,
            number
        );

        const portrait =
            isPortrait();

        document.documentElement
            .classList
            .toggle(
                'carry-needs-landscape',
                portrait
            );

        controller.classList.toggle(
            'carry-landscape-active',
            !portrait
        );

        gate.hidden = !portrait;

        gate.setAttribute(
            'aria-hidden',
            portrait
                ? 'false'
                : 'true'
        );
    }

    function queueSync() {
        if (state.syncQueued) {
            return;
        }

        state.syncQueued = true;

        requestAnimationFrame(
            syncLandscapeExperience
        );
    }

    function queueAfterNavigation() {
        /*
         * SPA navigation may change visible panels immediately
         * after the route/click handler finishes.
         */
        queueMicrotask(queueSync);

        window.setTimeout(
            queueSync,
            0
        );
    }

    function init() {
        ensurePortraitGate();

        const observer =
            new MutationObserver(queueSync);

        observer.observe(
            document.body,
            {
                subtree: true,
                childList: true,
                characterData: true,
                attributes: true,
                attributeFilter: [
                    'hidden',
                    'class',
                    'style',
                    'aria-hidden',
                    'open'
                ]
            }
        );

        window.addEventListener(
            'resize',
            queueSync,
            { passive: true }
        );

        window.addEventListener(
            'orientationchange',
            queueSync,
            { passive: true }
        );

        window.addEventListener(
            'popstate',
            queueAfterNavigation
        );

        window.addEventListener(
            'hashchange',
            queueAfterNavigation
        );

        window.addEventListener(
            'pageshow',
            queueAfterNavigation
        );

        document.addEventListener(
            'fullscreenchange',
            queueSync
        );

        /*
         * Bottom-nav / SPA clicks may switch page state without
         * a full navigation. Resync after those handlers run.
         */
        document.addEventListener(
            'click',
            queueAfterNavigation,
            true
        );

        if (
            screen.orientation &&
            typeof screen.orientation
                .addEventListener === 'function'
        ) {
            screen.orientation.addEventListener(
                'change',
                queueSync
            );
        }

        queueSync();
    }

    if (
        document.readyState === 'loading'
    ) {
        document.addEventListener(
            'DOMContentLoaded',
            init,
            { once: true }
        );
    } else {
        init();
    }
})();
