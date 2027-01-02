const CACHE_NAME = 'fog-portal-v256';
const MEDIA_CACHE_NAME = 'fog-portal-media-v256';
const WORSHIP_OFFLINE_AUDIO_CACHE = 'fog-worship-audio-offline-v1';
const MEDIA_CACHE_MAX_ENTRIES = 40;
const SHELL_FALLBACK_URL = '/index.html';
const FAQ_FALLBACK_URL = '/faq/index.html';

const ESSENTIAL_SHELL_ASSETS = [
    '/',
    '/index.html',
    '/manifest.json',
    '/play-manifest.json',
    '/faq/',
    '/faq/index.html',
    '/css/fog-faq.css?v=256',
    '/js/fog-faq.js?v=256',
    '/faq/faq.js',
    '/css/styles.css?v=157',
    '/css/v2-styles.css?v=12.2',
    '/css/v3-styles.css?v=256',
    '/css/v4-styles.css?v=12.2',
    '/css/community-spotlight-admin.css?v=1',
    '/css/community-spotlight-member.css?v=2',
    '/css/journey-dashboard.css?v=4',
    '/css/member-transition-intake.css?v=1',
    '/css/member-transition-journey.css?v=2',
    '/css/member-transition-leadership.css?v=2',
    '/css/ministry-discernment-leadership.css?v=1',
    '/css/community-features.css?v=3',
    '/css/fog-premium.css?v=17',
    '/css/games-phase2.css?v=20260929c1',
    '/css/campfire-challenge.css?v=5',
    '/css/campfire-challenge-live.css?v=9',
    '/css/campfire-carry-flame.css?v=6',
    '/css/campfire-carry-landscape.css?v=4',
    '/css/campfire-challenge-immersive.css?v=4',
    '/css/game-immersive.css?v=2',
    '/css/portal-portrait-polish.css?v=15',
    '/css/games-featured-top3.css?v=3',
    '/css/journal-premium.css?v=1',
    '/css/birthday-blessings.css?v=1',
    '/css/journal-guardian-guest.css',
    '/css/fog-calendar.css?v=154',
    '/css/fog-forms.css?v=1b4',
    '/css/embercare-roles.css?v=153',
    '/css/fog-equip.css?v=3a1',
    '/css/silas-ai.css?v=256',
    '/css/facilitator-hub.css?v=4b1',
    '/css/fog-theme-unified.css?v=160',
    '/css/fog-profile.css?v=157',
    '/css/fog-home.css?v=156',
    '/css/fog-home-spotlight.css?v=148',
    '/css/fog-event-details.css?v=150',
    '/css/fog-sites.css?v=155',
    '/css/ember-haven-3d.css?v=256',
    '/css/koinonia-public.css?v=256',
    '/js/offline-data.js?v=12.2',
    '/js/fog-offline-cache.js?v=256',
    '/js/fog-offline-outbox.js?v=256',
    '/js/fog-offline-checkin.js?v=160',
    '/js/legal-acceptance.js?v=1',
    '/js/app.js?v=13.42',
    '/js/fog-explorer-view.js?v=256',
    '/js/fog-event-media.js?v=158',
    '/js/fog-sites.js?v=155',
    '/js/fog-calendar.js?v=155',
    '/js/fog-bookings-workspace.js?v=158',
    '/js/fog-pass.js?v=153',
    '/js/fog-forms.js?v=1b4',
    '/js/fog-profile-forms.js?v=158',
    '/js/growth-event-mapping-ui.js?v=3',
    '/js/growth-journey-leadership.js?v=3',
    '/js/watchtower.js?v=2',
    '/js/prayer-covenant-monitor.js?v=4',
    '/js/v2-discipleship.js?v=12.5',
    '/js/worship-audio-engine.js?v=256',
    '/js/worship-pitch-worklet.js?v=256',
    '/js/v3-worship.js?v=256',
    '/js/v4-communications.js?v=12.3',
    '/js/community-spotlight-admin.js?v=4',
    '/js/community-spotlight-member.js?v=3',
    '/js/v6-gamification.js?v=12.3',
    '/js/v7-ai-assistant.js?v=12.2',
    '/js/v8-slingshot.js?v=13.3',
    '/js/v8-noahs-ark.js?v=13.1',
    '/js/v8-red-sea.js?v=13.0',
    '/js/v8-peters-leap.js?v=13.1',
    '/js/v8-jonahs-dive.js?v=13.0',
    '/js/v11-jericho.js?v=3',
    '/js/v12-fishers.js?v=1',
    '/js/v13-zacchaeus.js?v=1',
    '/js/v14-lost-sheep.js?v=2',
    '/js/v15-declaration-quest.js?v=1',
    '/js/v9-growth-games.js?v=13.0',
    '/js/v10-expansion.js?v=159',
    '/js/campfire-challenge.js?v=8',
    '/js/campfire-carry-flame.js?v=15',
    '/js/campfire-carry-portrait.js?v=16',
    '/js/campfire-challenge-live.js?v=15',
    '/js/campfire-challenge-immersive.js?v=7',
    '/js/member-broadcast.js?v=20260924b7',
    '/js/inbox-conversations.js?v=4',
    '/js/communications-conversations.js?v=3',
    '/js/communications-inbox-ux.js?v=5',
    '/js/game-immersive.js?v=2',
    '/js/embercare.js?v=158',
    '/js/event-roles-pro.js?v=2a1',
    '/js/fog-equip.js?v=158',
    '/js/silas-ai.js?v=256',
    '/js/facilitator-hub.js?v=165',
    '/js/koinonia-avatar.js?v=256',
    '/js/koinonia-avatar-icons.js?v=256',
    '/js/koinonia-mobile-controls.js?v=256',
    '/js/koinonia-scenic-horizon.js?v=256',
    '/js/koinonia-main-map-rig.js?v=256',
    '/js/koinonia-visual-pbr.js?v=256',
    '/js/koinonia-glb-loader.js?v=256',
    '/js/ember-haven-3d.js?v=256',
    '/js/ember-haven-chapters.js?v=256',
    '/js/koinonia-obby-core.js?v=256',
    '/js/koinonia-summit-trials.js?v=256',
    '/js/koinonia-builders-bay.js?v=256',
    '/js/koinonia-campaigns.js?v=256',
    '/js/koinonia-dawnbreak-3d.js?v=256',
    '/js/koinonia-campfires-ui.js?v=256',
    '/js/koinonia-alpha-session1.js?v=256',
    '/js/koinonia-alpha-session2.js?v=256',
    '/js/koinonia-alpha-hub.js?v=256',
    '/js/koinonia-world-map.js?v=256',
    '/js/koinonia-postcard.js?v=256',
    '/js/koinonia-sports.js?v=256',
    '/js/koinonia-sports-fest.js?v=256',
    '/js/koinonia-basketball-3v3.js?v=256',
    '/js/koinonia-story-dioramas-w1b.js?v=256',
    '/js/koinonia-story-dioramas-w2a.js?v=256',
    '/js/koinonia-story-dioramas-w2b.js?v=256',
    '/js/koinonia-story-rescue.js?v=256',
    '/js/koinonia-public-entry.js?v=256',
    '/js/koinonia-public-join.js?v=256',
    '/vendor/three/three.module.min.js',
    '/vendor/three/three.core.min.js',
    '/js/member-transition-intake.js?v=8',
    '/js/member-transition-journey.js?v=2',
    '/js/member-transition-leadership.js?v=2',
    '/js/ministry-discernment-leadership.js?v=2',
    '/js/journey-dashboard.js?v=158',
    '/js/postlaunch-hotfix.js?v=161',
    '/js/community-feature-polish.js?v=7',
    '/js/journal-crypto.js?v=1',
    '/js/journal-guardian-ui.js?v=1',
    '/js/journal-secure-controller.js?v=1',
    '/js/journal-premium-ui.js?v=1',
    '/js/journal-policy-admin.js?v=20260922c4',
    '/js/birthday-blessings-ui.js?v=157',
    '/js/groups-campfire-refinement.js?v=20260924g2',
    '/js/fog-home.js?v=158',
    '/js/fog-home-spotlight.js?v=158',
    '/js/journal-guardian-guest.js',
    '/journal-guardian.html',
    '/img/logo.png'
];

// Environment-specific / decorative icons cached resiliently via Promise.allSettled
// so a missing staging/prod icon never aborts Service Worker installation.
const OPTIONAL_SHELL_ASSETS = [
    '/apple-touch-icon.png',
    '/img/icon-prod.png',
    '/img/icon-staging.png',
    '/img/faith-quest-thumb.png',
    '/img/faith-reg-banner.png'
];

const ESSENTIAL_SHELL_ASSET_KEYS = new Set(ESSENTIAL_SHELL_ASSETS);

async function precacheResilient(cache, urls) {
    await Promise.allSettled(
        urls.map(async (assetUrl) => {
            try {
                const response = await fetch(assetUrl, { credentials: 'same-origin' });
                if (response && response.ok) {
                    await cache.put(assetUrl, response.clone());
                }
            } catch (_err) {
                // Spotty network or missing optional asset must not abort SW install.
            }
        })
    );
}

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(async (cache) => {
                await precacheResilient(cache, ESSENTIAL_SHELL_ASSETS);
                await precacheResilient(cache, OPTIONAL_SHELL_ASSETS);
            })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    const preservedCaches = new Set([CACHE_NAME, MEDIA_CACHE_NAME, WORSHIP_OFFLINE_AUDIO_CACHE]);
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys
                    .filter((key) => key.startsWith('fog-portal-') && !preservedCaches.has(key))
                    .map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

function isKnownLocalStaticAsset(url) {
    return ESSENTIAL_SHELL_ASSET_KEYS.has(url.pathname + url.search) ||
        ESSENTIAL_SHELL_ASSET_KEYS.has(url.pathname);
}

function isStaticAssetPrefix(pathname) {
    return (
        pathname.startsWith('/css/') ||
        pathname.startsWith('/js/') ||
        pathname.startsWith('/img/') ||
        pathname.startsWith('/fonts/') ||
        pathname.startsWith('/vendor/') ||
        pathname === '/manifest.json' ||
        pathname === '/play-manifest.json' ||
        pathname === '/apple-touch-icon.png' ||
        pathname === '/faq/faq.js'
    );
}

function isRuntimeJsOrCssPath(pathname) {
    return pathname.startsWith('/js/') || pathname.startsWith('/css/');
}

function isFaqPath(pathname) {
    return pathname === '/faq' || pathname === '/faq/' || pathname === '/faq/index.html';
}

async function trimCacheToLimit(cacheName, maxEntries) {
    try {
        const cache = await caches.open(cacheName);
        const keys = await cache.keys();
        if (keys.length <= maxEntries) return;
        const excess = keys.length - maxEntries;
        for (let i = 0; i < excess; i += 1) {
            await cache.delete(keys[i]);
        }
    } catch (_err) {
        // Ignore storage trim errors
    }
}

async function networkFirstNavigation(request, fallbackUrl, alternateKey) {
    try {
        const freshResponse = await fetch(request, { cache: 'no-store' });
        if (freshResponse && freshResponse.ok) {
            try {
                const cache = await caches.open(CACHE_NAME);
                await cache.put(fallbackUrl, freshResponse.clone());
                if (alternateKey) {
                    await cache.put(alternateKey, freshResponse.clone());
                }
            } catch (_cacheErr) {
                // Cache refresh failure must not block a fresh online response.
            }
        }
        return freshResponse;
    } catch (_error) {
        try {
            const cachedPrimary = await caches.match(fallbackUrl);
            if (cachedPrimary) return cachedPrimary;
            if (alternateKey) {
                const cachedAlt = await caches.match(alternateKey);
                if (cachedAlt) return cachedAlt;
            }
            const cachedReq = await caches.match(request);
            if (cachedReq) return cachedReq;
        } catch (_matchErr) {
            // Fall through to clean 503 offline response
        }
        return new Response('Koinonia is unavailable offline until it has been opened online once.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
    }
}

async function staleWhileRevalidateStatic(request, event) {
    let cachedResponse = null;
    try {
        cachedResponse = await caches.match(request);
    } catch (_err) {
        cachedResponse = null;
    }

    const networkUpdate = fetch(request, { cache: 'no-cache' })
        .then(async (networkResponse) => {
            if (networkResponse && networkResponse.ok) {
                try {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(request, networkResponse.clone());
                } catch (_cacheErr) {
                    // A cache-write failure must not break an otherwise valid online response.
                }
            }
            return networkResponse;
        })
        .catch(() => null);

    if (cachedResponse) {
        // Serve cached copy immediately while refreshing the cache in the background.
        const backgroundRefresh = networkUpdate.catch(() => null);
        if (event && typeof event.waitUntil === 'function') {
            event.waitUntil(backgroundRefresh);
        }
        return cachedResponse;
    }

    const fresh = await networkUpdate;
    if (fresh) return fresh;

    try {
        const fallback = await caches.match(request, { ignoreSearch: true });
        if (fallback) return fallback;
    } catch (_e) {}
    return new Response('', { status: 503, statusText: 'Offline' });
}

async function cacheFirstStatic(request) {
    try {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) return cachedResponse;
    } catch (_err) {
        // Continue to network
    }

    try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
            try {
                const cache = await caches.open(CACHE_NAME);
                await cache.put(request, networkResponse.clone());
            } catch (_cacheErr) {
                // A cache-write failure must not break an otherwise valid online response.
            }
        }
        return networkResponse;
    } catch (_netErr) {
        try {
            const fallback = await caches.match(request, { ignoreSearch: true });
            if (fallback) return fallback;
        } catch (_e) {}
        return new Response('', { status: 503, statusText: 'Offline' });
    }
}

async function staleWhileRevalidateUploads(request) {
    let cachedResponse = null;
    try {
        const mediaCache = await caches.open(MEDIA_CACHE_NAME);
        cachedResponse = await mediaCache.match(request);
    } catch (_err) {
        cachedResponse = null;
    }

    const networkUpdate = fetch(request)
        .then(async (networkResponse) => {
            if (networkResponse && networkResponse.ok) {
                try {
                    const mediaCache = await caches.open(MEDIA_CACHE_NAME);
                    await mediaCache.put(request, networkResponse.clone());
                    await trimCacheToLimit(MEDIA_CACHE_NAME, MEDIA_CACHE_MAX_ENTRIES);
                } catch (_cacheErr) {
                    // Ignore quota errors
                }
            }
            return networkResponse;
        })
        .catch(() => null);

    if (cachedResponse) {
        // Revalidate in background without rejecting
        networkUpdate.catch(() => null);
        return cachedResponse;
    }

    const fresh = await networkUpdate;
    if (fresh) return fresh;
    return new Response('', { status: 503, statusText: 'Media Unavailable Offline' });
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    // Strictly keep cross-origin, /api/* (including /api/koinonia/public/* and /api/koinonia/campfires/*), /play HTML, and /socket.io/* out of SW CacheStorage.
    if (url.origin !== self.location.origin) return;
    if (url.pathname.startsWith('/api/koinonia/public/')) return;
    if (url.pathname.startsWith('/api/koinonia/campfires/')) return;
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')) return;
    if (url.pathname === '/play' || url.pathname === '/play/' || url.pathname === '/play.html') return;
    if (url.pathname === '/play/join' || url.pathname === '/play/join/' || url.pathname === '/play-join.html') return;
    if (url.pathname === '/pass' || url.pathname.startsWith('/pass/')) return;
    if (url.pathname === '/reset-password' || url.pathname.startsWith('/reset-password/')) return;
    if (url.pathname === '/verify-email' || url.pathname.startsWith('/verify-email/')) return;
    if (url.pathname === '/claim' || url.pathname.startsWith('/claim/')) return;
    if (url.pathname === '/recover-account' || url.pathname.startsWith('/recover-account/')) return;
    if (url.pathname === '/js/claim.js' || url.pathname === '/css/claim.css') return;
    if (url.pathname === '/js/account-recovery.js') return;

    if (isFaqPath(url.pathname)) {
        event.respondWith(networkFirstNavigation(request, FAQ_FALLBACK_URL, '/faq/'));
        return;
    }

    if (request.mode === 'navigate' || url.pathname === '/' || url.pathname === '/index.html') {
        event.respondWith(networkFirstNavigation(request, SHELL_FALLBACK_URL, '/'));
        return;
    }

    if (url.pathname.startsWith('/uploads/')) {
        event.respondWith(staleWhileRevalidateUploads(request));
        return;
    }

    if (isRuntimeJsOrCssPath(url.pathname)) {
        event.respondWith(staleWhileRevalidateStatic(request, event));
        return;
    }

    if (isKnownLocalStaticAsset(url) || isStaticAssetPrefix(url.pathname)) {
        event.respondWith(cacheFirstStatic(request));
    }
});

// ==========================================
// PUSH NOTIFICATION BACKGROUND LISTENERS
// ==========================================

self.addEventListener('push', (e) => {
    const data = e.data ? e.data.json() : { title: 'FOG Ministries', body: 'You have a new message!' };

    const options = {
        body: data.body,
        icon: '/img/logo.png',
        badge: '/img/logo.png',
        vibrate: [200, 100, 200, 100, 200],
        data: data.url || '/'
    };

    e.waitUntil(
        self.registration.showNotification(data.title, options)
    );
});

self.addEventListener('notificationclick', (e) => {
    e.notification.close();

    const rawUrl = (e.notification && typeof e.notification.data === 'string' && e.notification.data.trim())
        ? e.notification.data.trim()
        : '/';
    let targetUrl;
    try {
        targetUrl = new URL(rawUrl, self.location.origin);
    } catch (_err) {
        targetUrl = new URL('/', self.location.origin);
    }
    const safeHref = targetUrl.origin === self.location.origin
        ? targetUrl.href
        : `${self.location.origin}/`;

    e.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (let i = 0; i < windowClients.length; i += 1) {
                const client = windowClients[i];
                try {
                    const clientUrl = new URL(client.url);
                    if (clientUrl.origin === self.location.origin && 'focus' in client) {
                        if (clientUrl.pathname !== targetUrl.pathname && 'navigate' in client) {
                            return client.navigate(safeHref)
                                .then(() => client.focus())
                                .catch(() => client.focus());
                        }
                        return client.focus();
                    }
                } catch (_err) {
                    // Ignore malformed client URL
                }
            }
            if (clients.openWindow) return clients.openWindow(safeHref);
            return undefined;
        })
    );
});
