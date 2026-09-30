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

    function controllerSurface() {
        const controller =
            document.querySelector('.carry-flame-controller');

        if (!controller) {
            return null;
        }

        const canvas =
            controller.querySelector(
                '#campfireCarryFlameControllerCanvas'
            );

        if (!canvas) {
            return null;
        }

        const style =
            window.getComputedStyle(controller);

        if (
            controller.hidden ||
            style.display === 'none' ||
            style.visibility === 'hidden'
        ) {
            return null;
        }

        return controller;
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

                <small
                    id="campfireCarryLandscapeHint"
                >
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

                const fullscreenTarget =
                    controller?.closest(
                        '[data-campfire-immersive]'
                    ) ||
                    controller ||
                    document.documentElement;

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
                    // Full Screen is best-effort only.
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
                    // iOS Safari commonly requires manual rotation.
                }

                queueSync();
            }
        );

        return gate;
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
            cooperative ? 'false' : 'true'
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

        const controller =
            controllerSurface();

        const gate =
            ensurePortraitGate();

        const sessionActive =
            Boolean(controller) &&
            isTouchDevice() &&
            isPhoneSized();

        document.documentElement
            .classList
            .toggle(
                'carry-landscape-session',
                sessionActive
            );

        if (!sessionActive) {
            gate.hidden = true;

            document.documentElement
                .classList
                .remove(
                    'carry-needs-landscape'
                );

            state.lastController
                ?.classList
                .remove(
                    'carry-landscape-active',
                    'carry-signals-hidden',
                    'carry-signals-enabled'
                );

            state.lastController = null;
            return;
        }

        state.lastController =
            controller;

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
                    'style'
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

        document.addEventListener(
            'fullscreenchange',
            queueSync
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
