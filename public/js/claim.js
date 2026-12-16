'use strict';

(() => {
    const TOKEN_PATTERN = '[A-Za-z0-9_-]{43}';
    const rawHash = window.location.hash || '';

    const memberAccessMatch =
        new RegExp(`^#access=(${TOKEN_PATTERN})$`)
            .exec(rawHash);

    const legacyClaimMatch =
        new RegExp(`^#(${TOKEN_PATTERN})$`)
            .exec(rawHash);

    let memberAccessCode =
        memberAccessMatch
            ? memberAccessMatch[1]
            : null;

    let claimToken =
        legacyClaimMatch
            ? legacyClaimMatch[1]
            : null;

    window.history.replaceState(
        null,
        '',
        '/claim'
    );

    let publicConfigPromise = null;

    const loadPublicConfig = () => {
        if (
            window.__FOG_PUBLIC_CONFIG__ &&
            typeof window.__FOG_PUBLIC_CONFIG__ === 'object'
        ) {
            return Promise.resolve(window.__FOG_PUBLIC_CONFIG__);
        }
        if (publicConfigPromise) {
            return publicConfigPromise;
        }
        publicConfigPromise = fetch('/api/config/public', {
            method: 'GET',
            credentials: 'same-origin',
            headers: { Accept: 'application/json' }
        })
            .then(res => (res && res.ok ? res.json() : null))
            .then(data => {
                const clientId =
                    data && typeof data.googleOauthClientId === 'string'
                        ? data.googleOauthClientId.trim()
                        : '';
                const enabled = Boolean(
                    data && data.googleSignInEnabled && clientId
                );
                const normalized = {
                    googleOauthClientId: enabled ? clientId : null,
                    googleSignInEnabled: enabled
                };
                window.__FOG_PUBLIC_CONFIG__ = normalized;
                return normalized;
            })
            .catch(() => {
                const fallback = {
                    googleOauthClientId: null,
                    googleSignInEnabled: false
                };
                window.__FOG_PUBLIC_CONFIG__ = fallback;
                return fallback;
            });
        return publicConfigPromise;
    };

    document.addEventListener(
        'DOMContentLoaded',
        async () => {
            const status =
                document.getElementById(
                    'claimStatus'
                );

            const actions =
                document.getElementById(
                    'claimActions'
                );

            const success =
                document.getElementById(
                    'claimSuccess'
                );

            const loginHelp =
                document.getElementById(
                    'claimLoginHelp'
                );

            const signInIdentity =
                document.getElementById(
                    'claimSignInIdentity'
                );

            const loginIdentifierElement =
                document.getElementById(
                    'claimLoginIdentifier'
                );

            const copyIdentifierButton =
                document.getElementById(
                    'claimCopyIdentifier'
                );

            const copyStatus =
                document.getElementById(
                    'claimCopyStatus'
                );

            const successIdentity =
                document.getElementById(
                    'claimSuccessIdentity'
                );

            const successLoginIdentifier =
                document.getElementById(
                    'claimSuccessLoginIdentifier'
                );

            const offline =
                document.getElementById(
                    'claimOffline'
                );

            const passwordForm =
                document.getElementById(
                    'claimPasswordForm'
                );

            const password =
                document.getElementById(
                    'claimPassword'
                );

            const confirmation =
                document.getElementById(
                    'claimPasswordConfirm'
                );

            const existing =
                document.getElementById(
                    'claimExistingAccount'
                );

            const existingButton =
                document.getElementById(
                    'claimExistingButton'
                );

            const googleStatus =
                document.getElementById(
                    'claimGoogleStatus'
                );

            const googleButton =
                document.getElementById(
                    'claimGoogleButton'
                );

            const claimIntro =
                document.querySelector(
                    '#claimActions .claim-intro'
                );

            const claimDivider =
                document.querySelector(
                    '#claimActions .claim-divider'
                );

            const resolved =
                document.getElementById(
                    'memberAccessResolved'
                );

            const resolvedMessage =
                document.getElementById(
                    'memberAccessMessage'
                );

            const resolvedIdentity =
                document.getElementById(
                    'memberAccessIdentity'
                );

            const resolvedIdentifier =
                document.getElementById(
                    'memberAccessLoginIdentifier'
                );

            const resolvedSignIn =
                document.getElementById(
                    'memberAccessSignIn'
                );

            const resolvedRecovery =
                document.getElementById(
                    'memberAccessRecovery'
                );

            const resolvedContinue =
                document.getElementById(
                    'memberAccessContinue'
                );

            if (
                !status ||
                !actions ||
                !success ||
                !signInIdentity ||
                !loginIdentifierElement ||
                !copyIdentifierButton ||
                !copyStatus ||
                !successIdentity ||
                !successLoginIdentifier ||
                !passwordForm ||
                !password ||
                !confirmation ||
                !resolved ||
                !resolvedMessage ||
                !resolvedIdentity ||
                !resolvedIdentifier ||
                !resolvedSignIn ||
                !resolvedRecovery ||
                !resolvedContinue
            ) {
                return;
            }

            let loginIdentifier = null;
            let activationReady = false;
            let googleLoaded = false;

            const updateConnectivity = () => {
                if (offline) {
                    offline.hidden =
                        navigator.onLine;
                }
            };

            updateConnectivity();

            window.addEventListener(
                'online',
                updateConnectivity
            );

            window.addEventListener(
                'offline',
                updateConnectivity
            );

            const hideResolved = () => {
                resolved.hidden = true;
                resolvedIdentity.hidden = true;
                resolvedSignIn.hidden = true;
                resolvedRecovery.hidden = true;
                resolvedContinue.hidden = true;
                resolvedIdentifier.textContent = '';
                resolvedMessage.textContent = '';
            };

            const showFailure = message => {
                loginIdentifier = null;
                activationReady = false;

                loginIdentifierElement.textContent = '';
                signInIdentity.hidden = true;
                actions.hidden = true;
                success.hidden = true;

                hideResolved();

                status.hidden = false;
                status.textContent = message;
            };

            const showSuccess = identifier => {
                claimToken = null;
                memberAccessCode = null;
                activationReady = false;

                const confirmedIdentifier =
                    identifier ||
                    loginIdentifier;

                password.value = '';
                confirmation.value = '';

                actions.hidden = true;
                resolved.hidden = true;
                status.hidden = true;
                success.hidden = false;

                if (confirmedIdentifier) {
                    successLoginIdentifier.textContent =
                        confirmedIdentifier;

                    successIdentity.hidden =
                        false;
                }

                loginHelp.textContent =
                    confirmedIdentifier
                        ? 'Use this Sign-in ID with your private password, or choose Continue with Google if you connected Google.'
                        : 'Please sign in again using the method you just activated.';
            };

            const loadGoogleButton = async () => {
                if (
                    googleLoaded ||
                    !activationReady ||
                    !googleButton
                ) {
                    return;
                }

                const publicConfig = await loadPublicConfig();
                if (
                    !activationReady ||
                    !publicConfig ||
                    !publicConfig.googleSignInEnabled ||
                    !publicConfig.googleOauthClientId
                ) {
                    if (googleButton) googleButton.hidden = true;
                    if (googleStatus) googleStatus.hidden = true;
                    if (claimDivider) claimDivider.hidden = true;
                    return;
                }

                googleLoaded = true;

                const googleClientId = publicConfig.googleOauthClientId;

                const hideClaimGoogleUi = () => {
                    if (googleButton) {
                        googleButton.hidden = true;
                        googleButton.style.display = 'none';
                    }
                    if (googleStatus) {
                        googleStatus.hidden = true;
                        googleStatus.style.display = 'none';
                    }
                    if (claimDivider) {
                        claimDivider.hidden = true;
                        claimDivider.style.display = 'none';
                    }
                };

                const showClaimGoogleUi = () => {
                    if (googleButton) {
                        googleButton.hidden = false;
                        googleButton.style.display = '';
                    }
                    if (googleStatus) {
                        googleStatus.hidden = false;
                        googleStatus.style.display = '';
                    }
                    if (claimDivider) {
                        claimDivider.hidden = false;
                        claimDivider.style.display = '';
                    }
                };

                const isGsiReady = () => Boolean(
                    window.google &&
                    window.google.accounts &&
                    window.google.accounts.id &&
                    typeof window.google.accounts.id.initialize === 'function' &&
                    typeof window.google.accounts.id.renderButton === 'function'
                );

                const renderClaimGoogleButton = () => {
                    if (!isGsiReady() || !activationReady) {
                        return false;
                    }

                    showClaimGoogleUi();

                    if (
                        !window.__fogGsiInitialized ||
                        window.__fogGsiInitializedClientId !== googleClientId
                    ) {
                        window.google.accounts.id.initialize({
                            client_id:
                                googleClientId,
                            callback:
                                window.handleClaimGoogleCredential,
                            auto_select:
                                false
                        });
                        window.__fogGsiInitialized = true;
                        window.__fogGsiInitializedClientId = googleClientId;
                    }

                    const measuredWidth = googleButton.clientWidth || 0;
                    const containerWidth = measuredWidth >= 200 ? measuredWidth : 300;
                    googleButton.textContent = '';
                    window.google.accounts.id.renderButton(
                        googleButton,
                        {
                            type:
                                'standard',
                            theme:
                                'outline',
                            size:
                                'large',
                            width: Math.min(340, containerWidth || 300),
                            text:
                                'continue_with',
                            shape:
                                'rectangular'
                        }
                    );
                    return true;
                };

                if (renderClaimGoogleButton()) {
                    return;
                }

                let pollId = null;
                let timeoutId = null;
                let settled = false;
                let googleScript = document.querySelector(
                    'script[data-fog-gsi-client="1"], script[src^="https://accounts.google.com/gsi/client"]'
                );

                const cleanupGsiWatch = () => {
                    if (pollId !== null) {
                        clearInterval(pollId);
                        pollId = null;
                    }
                    if (timeoutId !== null) {
                        clearTimeout(timeoutId);
                        timeoutId = null;
                    }
                    if (googleScript) {
                        googleScript.removeEventListener('load', onGsiLoad);
                        googleScript.removeEventListener('error', onGsiError);
                    }
                };

                const onGsiLoad = () => {
                    if (settled) return;
                    if (renderClaimGoogleButton()) {
                        settled = true;
                        cleanupGsiWatch();
                    }
                };

                const onGsiError = () => {
                    if (settled) return;
                    settled = true;
                    cleanupGsiWatch();
                    googleLoaded = false;
                    hideClaimGoogleUi();
                };

                if (!googleScript) {
                    googleScript =
                        document.createElement(
                            'script'
                        );
                    googleScript.src =
                        'https://accounts.google.com/gsi/client';
                    googleScript.async = true;
                    googleScript.defer = true;
                    googleScript.setAttribute('data-fog-gsi-client', '1');
                    googleScript.addEventListener('load', onGsiLoad);
                    googleScript.addEventListener('error', onGsiError);
                    document.head.appendChild(
                        googleScript
                    );
                } else {
                    googleScript.addEventListener('load', onGsiLoad);
                    googleScript.addEventListener('error', onGsiError);
                }

                pollId = setInterval(() => {
                    if (settled) return;
                    if (renderClaimGoogleButton()) {
                        settled = true;
                        cleanupGsiWatch();
                    }
                }, 150);

                timeoutId = setTimeout(() => {
                    if (settled) return;
                    if (!renderClaimGoogleButton()) {
                        settled = true;
                        cleanupGsiWatch();
                        googleLoaded = false;
                        hideClaimGoogleUi();
                    }
                }, 10000);
            };

            const showActivation = ({
                member,
                identifier,
                token,
                reusable = false
            }) => {
                if (
                    !member ||
                    !member.name ||
                    typeof identifier !==
                        'string' ||
                    !identifier.trim() ||
                    typeof token !==
                        'string'
                ) {
                    throw new Error(
                        'invalid-claim'
                    );
                }

                claimToken = token;
                loginIdentifier =
                    identifier.trim();

                activationReady = true;

                hideResolved();

                status.hidden = false;
                status.textContent =
                    reusable
                        ? `Welcome, ${member.name}! Your Member Access QR is ready. Finish connecting your Community Portal account.`
                        : `Welcome, ${member.name}! This invitation connects your existing FOG membership to the Community Portal.`;

                loginIdentifierElement.textContent =
                    loginIdentifier;

                signInIdentity.hidden = false;
                actions.hidden = false;
                success.hidden = true;

                if (claimIntro) {
                    claimIntro.hidden = false;
                }

                if (googleButton) {
                    googleButton.hidden = false;
                }

                if (googleStatus) {
                    googleStatus.hidden = false;
                }

                if (claimDivider) {
                    claimDivider.hidden = false;
                }

                passwordForm.hidden = false;

                if (existing) {
                    existing.hidden = true;
                }

                loadGoogleButton();
            };

            const showResolvedAccess = preview => {
                claimToken = null;
                activationReady = false;

                actions.hidden = true;
                success.hidden = true;
                status.hidden = true;

                resolved.hidden = false;

                resolvedMessage.textContent =
                    preview.message ||
                    'Choose how you would like to continue.';

                const identifier =
                    typeof preview.login_identifier ===
                        'string'
                        ? preview.login_identifier.trim()
                        : '';

                if (identifier) {
                    resolvedIdentifier.textContent =
                        identifier;

                    resolvedIdentity.hidden =
                        false;
                } else {
                    resolvedIdentifier.textContent =
                        '';

                    resolvedIdentity.hidden =
                        true;
                }

                resolvedSignIn.hidden = true;
                resolvedRecovery.hidden = true;
                resolvedContinue.hidden = true;

                if (
                    preview.state ===
                    'signed_in'
                ) {
                    resolvedContinue.href =
                        preview.continue_url ||
                        '/';

                    resolvedContinue.hidden =
                        false;

                    return;
                }

                if (
                    preview.state ===
                    'claimed'
                ) {
                    resolvedSignIn.href =
                        preview.sign_in_url ||
                        '/';

                    resolvedRecovery.href =
                        preview.recovery_url ||
                        '/';

                    resolvedSignIn.hidden =
                        false;

                    resolvedRecovery.hidden =
                        false;

                    return;
                }

                if (
                    preview.state ===
                    'admin_review'
                ) {
                    return;
                }

                throw new Error(
                    'invalid-member-access-state'
                );
            };

            const submitActivation =
                async (
                    pathname,
                    extraBody
                ) => {
                    if (!claimToken) {
                        throw new Error(
                            'invalid-claim'
                        );
                    }

                    const response =
                        await fetch(
                            pathname,
                            {
                                method:
                                    'POST',
                                credentials:
                                    'same-origin',
                                cache:
                                    'no-store',
                                headers: {
                                    'Content-Type':
                                        'application/json'
                                },
                                body:
                                    JSON.stringify({
                                        token:
                                            claimToken,
                                        ...extraBody
                                    })
                            }
                        );

                    const body =
                        await response.json();

                    if (
                        !response.ok ||
                        !body.success
                    ) {
                        throw new Error(
                            body.error ||
                            'Unable to connect this account.'
                        );
                    }

                    showSuccess(
                        body.login_identifier ||
                        null
                    );
                };

            copyIdentifierButton.addEventListener(
                'click',
                async () => {
                    if (!loginIdentifier) {
                        return;
                    }

                    try {
                        await navigator.clipboard.writeText(
                            loginIdentifier
                        );

                        copyStatus.textContent =
                            'Sign-in ID copied.';
                    } catch (error) {
                        copyStatus.textContent =
                            'Copy was unavailable. Press and hold the Sign-in ID to copy it.';
                    }
                }
            );

            passwordForm.addEventListener(
                'submit',
                async event => {
                    event.preventDefault();

                    if (!activationReady) {
                        return;
                    }

                    if (
                        password.value !==
                        confirmation.value
                    ) {
                        status.textContent =
                            'The passwords do not match.';

                        return;
                    }

                    if (
                        password.value.length <
                            8 ||
                        password.value.length >
                            128 ||
                        !/\S/.test(
                            password.value
                        )
                    ) {
                        status.textContent =
                            'Password must be 8 to 128 characters and contain meaningful content.';

                        return;
                    }

                    const button =
                        passwordForm.querySelector(
                            'button[type="submit"]'
                        );

                    button.disabled = true;

                    try {
                        await submitActivation(
                            '/api/account-claim/activate-password',
                            {
                                password:
                                    password.value
                            }
                        );
                    } catch (error) {
                        status.textContent =
                            error.message ===
                            'invalid-claim'
                                ? 'This activation is no longer active.'
                                : error.message;
                    } finally {
                        button.disabled =
                            false;
                    }
                }
            );

            if (existingButton) {
                existingButton.addEventListener(
                    'click',
                    async () => {
                        existingButton.disabled =
                            true;

                        try {
                            await submitActivation(
                                '/api/account-claim/complete',
                                {}
                            );
                        } catch (error) {
                            status.textContent =
                                'This signed-in account cannot be connected to this membership.';
                        } finally {
                            existingButton.disabled =
                                false;
                        }
                    }
                );
            }

            window.handleClaimGoogleCredential =
                async response => {
                    if (
                        !activationReady ||
                        !response ||
                        typeof response.credential !==
                            'string'
                    ) {
                        return;
                    }

                    if (googleStatus) {
                        googleStatus.textContent =
                            'Connecting your Google account…';
                    }

                    try {
                        await submitActivation(
                            '/api/account-claim/activate-google',
                            {
                                google_token:
                                    response.credential
                            }
                        );
                    } catch (error) {
                        if (googleStatus) {
                            googleStatus.textContent =
                                'This Google account could not be connected. Please choose another method or request help.';
                        }
                    }
                };

            try {
                if (memberAccessCode) {
                    const response =
                        await fetch(
                            '/api/member-access/preview',
                            {
                                method:
                                    'POST',
                                credentials:
                                    'same-origin',
                                cache:
                                    'no-store',
                                headers: {
                                    'Content-Type':
                                        'application/json'
                                },
                                body:
                                    JSON.stringify({
                                        access_code:
                                            memberAccessCode
                                    })
                            }
                        );

                    const preview =
                        await response.json();

                    if (
                        !response.ok ||
                        !preview.success
                    ) {
                        throw new Error(
                            preview.error ||
                            'invalid-member-access'
                        );
                    }

                    if (
                        preview.state ===
                        'activation'
                    ) {
                        showActivation({
                            member:
                                preview.member,
                            identifier:
                                preview.login_identifier,
                            token:
                                preview.activation_token,
                            reusable:
                                true
                        });
                    } else {
                        showResolvedAccess(
                            preview
                        );
                    }

                    return;
                }

                if (!claimToken) {
                    showFailure(
                        'This account invitation is invalid or incomplete. Ask a ministry administrator for help.'
                    );

                    return;
                }

                const previewResponse =
                    await fetch(
                        '/api/account-claim/preview',
                        {
                            method:
                                'POST',
                            credentials:
                                'same-origin',
                            cache:
                                'no-store',
                            headers: {
                                'Content-Type':
                                    'application/json'
                            },
                            body:
                                JSON.stringify({
                                    token:
                                        claimToken
                                })
                        }
                    );

                const preview =
                    await previewResponse.json();

                if (
                    !previewResponse.ok ||
                    !preview.success ||
                    !preview.member ||
                    !preview.member.name ||
                    typeof preview.login_identifier !==
                        'string' ||
                    !preview.login_identifier.trim()
                ) {
                    throw new Error(
                        'invalid-claim'
                    );
                }

                showActivation({
                    member:
                        preview.member,
                    identifier:
                        preview.login_identifier,
                    token:
                        claimToken,
                    reusable:
                        false
                });
            } catch (error) {
                showFailure(
                    navigator.onLine
                        ? (
                            error &&
                            error.message &&
                            ![
                                'invalid-claim',
                                'invalid-member-access',
                                'invalid-member-access-state'
                            ].includes(
                                error.message
                            )
                                ? error.message
                                : 'This access link is invalid, no longer active, or requires administrator help.'
                        )
                        : 'An internet connection is required to check this access link.'
                );
            }
        }
    );
})();
