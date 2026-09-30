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
