/* ==========================================================================
   FOG Portal v140 — Minimalist 4-Zone Home Controller
   Progressive Disclosure Doors · Manila Greeting · Daily Manna · Leader Strip
   Zero inline onclick/oninput/onsubmit · Strict escapeHtml() · Delegated data-home-*
   ========================================================================== */
(function (root, factory) {
    'use strict';

    const api = factory(root, root && root.document ? root.document : null);

    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    if (root) {
        root.FogHome = api;
    }
})(typeof window !== 'undefined' ? window : globalThis, function (window, document) {
    'use strict';

    const DEFAULT_FALLBACK_VERSE = 'The Lord is my shepherd; I shall not want. — Psalm 23:1';
    const SUPERADMIN_EMAIL = 'celsocreeriii@gmail.com';
    const MANNA_SESSION_CACHE_PREFIX = 'fog_home_manna_v1_';

    const state = {
        initialized: false,
        activeSheet: null,
        mannaLoaded: false,
        mannaLoadedForDate: null,
        mannaLoading: false,
        pointsSyncedForId: null,
        syncingGreeting: false,
        syncingEventsCard: false,
        eventsObserver: null,
        leaderRefreshTimer: null
    };

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getManilaHour(referenceDate) {
        const date = referenceDate instanceof Date ? referenceDate : new Date();
        try {
            const parts = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Asia/Manila',
                hour: 'numeric',
                hour12: false
            }).formatToParts(date);
            const hourPart = parts.find(p => p.type === 'hour');
            const parsed = Number(hourPart ? hourPart.value : NaN);
            if (Number.isFinite(parsed)) {
                return parsed === 24 ? 0 : parsed;
            }
        } catch (err) {
            // fallback to UTC+8 offset if Intl timeZone is unavailable
        }
        return (date.getUTCHours() + 8) % 24;
    }

    function getManilaGreetingPrefix(referenceDate) {
        const hour = getManilaHour(referenceDate);
        if (hour >= 4 && hour < 12) return 'Good morning';
        if (hour >= 12 && hour < 18) return 'Good afternoon';
        return 'Good evening';
    }

    function getManilaDateKey(referenceDate) {
        const date = referenceDate instanceof Date ? referenceDate : new Date();
        try {
            const parts = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Manila',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).formatToParts(date);
            const year = parts.find(p => p.type === 'year');
            const month = parts.find(p => p.type === 'month');
            const day = parts.find(p => p.type === 'day');
            if (year && month && day) {
                return `${year.value}-${month.value}-${day.value}`;
            }
        } catch (err) {
            // fallback to UTC+8 offset if Intl timeZone is unavailable
        }
        const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
        const y = shifted.getUTCFullYear();
        const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
        const d = String(shifted.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function formatManilaDateEyebrow(referenceDate) {
        const date = referenceDate instanceof Date ? referenceDate : new Date();
        try {
            const formatted = new Intl.DateTimeFormat('en-US', {
                timeZone: 'Asia/Manila',
                weekday: 'long',
                month: 'short',
                day: 'numeric'
            }).format(date);
            if (formatted && typeof formatted === 'string') {
                return formatted.toUpperCase();
            }
        } catch (err) {
            // fallback to UTC+8 offset if Intl timeZone is unavailable
        }
        const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
        const weekdays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
        const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        return `${weekdays[shifted.getUTCDay()]}, ${months[shifted.getUTCMonth()]} ${shifted.getUTCDate()}`;
    }

    function getMannaSessionCacheKey(referenceDate) {
        return `${MANNA_SESSION_CACHE_PREFIX}${getManilaDateKey(referenceDate)}`;
    }

    function readMannaSessionCache(referenceDate) {
        try {
            if (!window || !window.sessionStorage) return null;
            const raw = window.sessionStorage.getItem(getMannaSessionCacheKey(referenceDate));
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return null;
            if (!parsed.snippet && !parsed.season) return null;
            return parsed;
        } catch (err) {
            return null;
        }
    }

    function writeMannaSessionCache(payload, referenceDate) {
        try {
            if (!window || !window.sessionStorage || !payload) return;
            window.sessionStorage.setItem(
                getMannaSessionCacheKey(referenceDate),
                JSON.stringify({
                    season: payload.season || 'Daily Readings',
                    snippet: payload.snippet || DEFAULT_FALLBACK_VERSE,
                    meta: payload.meta || '',
                    snippetData: payload.snippetData || null,
                    liturgicalData: payload.liturgicalData || null,
                    cachedAt: Date.now()
                })
            );
        } catch (err) {
            // ignore quota / private mode errors
        }
    }

    function extractFirstName(member, fallbackText) {
        const rawName = member && typeof member.name === 'string' ? member.name.trim() : '';
        if (rawName) {
            return rawName.split(/\s+/)[0] || '';
        }
        if (typeof fallbackText === 'string') {
            const match = fallbackText.match(/^(?:Welcome home|Good (?:morning|afternoon|evening)),\s*(.+)$/i);
            if (match && match[1]) {
                return match[1].trim().split(/\s+/)[0] || '';
            }
        }
        return '';
    }

    function formatManilaGreeting(member, referenceDate, fallbackText) {
        const prefix = getManilaGreetingPrefix(referenceDate);
        const firstName = extractFirstName(member, fallbackText);
        return firstName ? `${prefix}, ${firstName}` : prefix;
    }

    function isAuthenticated(env) {
        const ctx = env || window;
        if (!ctx) return false;
        if (ctx.koinoniaAuthStatus === 'authenticated') return true;
        return Boolean(
            ctx.currentMember &&
            Number.isSafeInteger(Number(ctx.currentMember.id)) &&
            Number(ctx.currentMember.id) > 0 &&
            ctx.koinoniaAuthStatus !== 'guest' &&
            ctx.koinoniaAuthStatus !== 'unauthenticated'
        );
    }

    function isSuperAdmin(env) {
        const ctx = env || window;
        return Boolean(ctx && ctx.currentUser === SUPERADMIN_EMAIL);
    }

    function checkPerm(perm, env) {
        const ctx = env || window;
        if (!ctx || typeof ctx.hasPerm !== 'function') return false;
        try {
            return Boolean(ctx.hasPerm(perm));
        } catch (err) {
            return false;
        }
    }

    function getAuthorizedLeaderShortcuts(env) {
        const ctx = env || window;
        if (!isAuthenticated(ctx)) return [];

        const superAdmin = isSuperAdmin(ctx);
        const hasEmberCare = Boolean(
            (ctx.EmberCare && typeof ctx.EmberCare.canAccessEmberCare === 'function' && ctx.EmberCare.canAccessEmberCare()) ||
            superAdmin ||
            checkPerm('access_shepherd_lead', ctx) ||
            checkPerm('access_ministry_care', ctx) ||
            checkPerm('access_facilitator_care', ctx)
        );
        const hasFacilitatorHub = Boolean(
            (ctx.FacilitatorHub && typeof ctx.FacilitatorHub.canAccessHub === 'function' && ctx.FacilitatorHub.canAccessHub()) ||
            superAdmin ||
            checkPerm('access_shepherd_lead', ctx) ||
            checkPerm('access_facilitator_care', ctx) ||
            checkPerm('access_facilitator_trainee', ctx)
        );
        const hasFogEquipLeader = Boolean(
            superAdmin ||
            hasEmberCare ||
            hasFacilitatorHub ||
            checkPerm('access_shepherd_lead', ctx) ||
            checkPerm('manage_permissions', ctx) ||
            checkPerm('access_permissions', ctx) ||
            checkPerm('access_ministry_care', ctx) ||
            checkPerm('access_facilitator_care', ctx) ||
            checkPerm('access_facilitator_trainee', ctx)
        );
        const hasSilasAi = Boolean(
            superAdmin ||
            checkPerm('access_ai', ctx)
        );

        const shortcuts = [];
        if (hasEmberCare) {
            shortcuts.push({ key: 'embercare', icon: '🔥', label: 'FlameKeep' });
        }
        if (hasFacilitatorHub) {
            shortcuts.push({ key: 'facilitator-hub', icon: '🤝', label: 'Facilitator Hub' });
        }
        if (hasFogEquipLeader) {
            shortcuts.push({ key: 'fog-equip', icon: '🎓', label: 'FOG Equip' });
        }
        if (hasSilasAi) {
            shortcuts.push({ key: 'silas-ai', icon: '✨', label: 'Silas AI' });
        }
        return shortcuts;
    }

    function canManageForms(env) {
        const ctx = env || window;
        if (!isAuthenticated(ctx)) return false;
        if (isSuperAdmin(ctx)) return true;
        if (
            checkPerm('access_forms', ctx) ||
            checkPerm('access_directory', ctx) ||
            checkPerm('access_events', ctx) ||
            checkPerm('access_permissions', ctx)
        ) {
            return true;
        }
        if (document && document.querySelector('[data-fog-forms-nav="open"]')) {
            return true;
        }
        return false;
    }

    function syncDateEyebrow(referenceDate) {
        if (!document) return;
        const dateEl = document.getElementById('fogHomeDateEyebrow') ||
            document.querySelector('#pulseDashboardTab .fh-greeting-subtitle');
        if (!dateEl) return;
        const desired = formatManilaDateEyebrow(referenceDate || new Date());
        if (dateEl.textContent !== desired) {
            dateEl.textContent = desired;
        }
    }

    function syncHomeActiveState() {
        if (!document || !document.body) return false;
        const homeTab = document.getElementById('pulseDashboardTab');
        const wasActive = document.body.classList.contains('fog-home-active');
        const isHomeActive = Boolean(
            homeTab &&
            homeTab.classList.contains('active') &&
            homeTab.style.display !== 'none'
        );
        document.body.classList.toggle('fog-home-active', isHomeActive);
        if (isHomeActive && !wasActive && window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
            void window.FogHomeSpotlight.refresh({ force: false });
        } else if (!isHomeActive && wasActive && window.FogHomeSpotlight && typeof window.FogHomeSpotlight.stopAutoAdvance === 'function') {
            window.FogHomeSpotlight.stopAutoAdvance();
        }
        return isHomeActive;
    }

    function syncGreeting() {
        if (!document || state.syncingGreeting) return;
        syncDateEyebrow();
        const greetingEl = document.getElementById('journeyHomeGreeting');
        if (!greetingEl) return;
        const desired = formatManilaGreeting(window.currentMember || null, new Date(), greetingEl.textContent);
        if (greetingEl.textContent !== desired) {
            state.syncingGreeting = true;
            greetingEl.textContent = desired;
            state.syncingGreeting = false;
        }
    }

    function updatePointsDisplay(pointsValue) {
        if (!document) return;
        const target = document.getElementById('fogHomePointsValue');
        if (!target) return;
        const num = Number(pointsValue);
        const safe = Number.isFinite(num) && num >= 0 ? Math.floor(num) : 0;
        target.textContent = safe.toLocaleString();
    }

    async function syncHomePoints(force) {
        if (!document) return;
        const member = window.currentMember || null;
        const profilePoints = document.getElementById('myPointsValue');
        if (profilePoints && profilePoints.textContent && /\d/.test(profilePoints.textContent)) {
            const parsed = Number(String(profilePoints.textContent).replace(/[^\d.-]/g, ''));
            if (Number.isFinite(parsed)) {
                updatePointsDisplay(parsed);
            }
        } else if (member && member.points != null) {
            updatePointsDisplay(member.points);
        }

        const memberId = member && Number(member.id);
        if (
            !Number.isSafeInteger(memberId) ||
            memberId <= 0 ||
            !isAuthenticated()
        ) {
            return;
        }
        if (window.koinoniaAuthStatus === 'offline-readonly' || (window.navigator && window.navigator.onLine === false)) {
            if (window.FogOfflineCache && typeof window.FogOfflineCache.get === 'function') {
                const cachedPts = await window.FogOfflineCache
                    .get(`/api/gamification/points/${encodeURIComponent(memberId)}`, { memberId })
                    .catch(() => null);
                if (cachedPts && cachedPts.data && cachedPts.data.points != null) {
                    updatePointsDisplay(cachedPts.data.points);
                }
            }
            return;
        }
        if (!force && state.pointsSyncedForId === memberId) return;
        state.pointsSyncedForId = memberId;

        try {
            const res = await fetch(`/api/gamification/points/${encodeURIComponent(memberId)}`, {
                credentials: 'same-origin',
                cache: 'no-store'
            });
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.points != null) {
                updatePointsDisplay(data.points);
            }
        } catch (err) {
            // keep cached or member points silently
        }
    }

    function renderDailyManna(seasonText, snippetText, metaText) {
        if (!document) return;
        const seasonEl = document.getElementById('fogHomeMannaSeason');
        const snippetEl = document.getElementById('fogHomeMannaSnippet');
        const metaEl = document.getElementById('fogHomeMannaMeta');

        const cleanSeason = typeof seasonText === 'string' && seasonText.trim()
            ? seasonText.trim()
            : 'Daily Readings';
        const cleanSnippet = typeof snippetText === 'string' && snippetText.trim()
            ? snippetText.trim()
            : DEFAULT_FALLBACK_VERSE;
        const cleanMeta = typeof metaText === 'string' && metaText.trim()
            ? metaText.trim()
            : 'A calm two-minute pause in God’s Word.';

        if (seasonEl) seasonEl.textContent = cleanSeason;
        if (snippetEl) snippetEl.textContent = `"${cleanSnippet.replace(/^["“]+|["”]+$/g, '')}"`;
        if (metaEl) metaEl.textContent = cleanMeta;
    }

    async function loadHomeDailyManna(force) {
        if (!document) return;
        if (state.mannaLoading) return;
        const todayKey = getManilaDateKey();
        if (state.mannaLoaded && state.mannaLoadedForDate === todayKey && !force) return;
        if (!document.getElementById('fogHomeDailyManna')) return;

        const sessionCached = readMannaSessionCache();
        if (sessionCached && sessionCached.snippet) {
            renderDailyManna(sessionCached.season, sessionCached.snippet, sessionCached.meta);
            if (!force) {
                state.mannaLoaded = true;
                state.mannaLoadedForDate = todayKey;
                return;
            }
        }

        state.mannaLoading = true;

        try {
            if (!sessionCached && window.KoinoniaOfflineData && typeof window.KoinoniaOfflineData.getPublicContent === 'function') {
                const cachedSnippet = await window.KoinoniaOfflineData.getPublicContent('readings_snippet').catch(() => null);
                if (cachedSnippet && (cachedSnippet.snippet || cachedSnippet.daily_gospel)) {
                    renderDailyManna(
                        cachedSnippet.season || cachedSnippet.liturgical_season || 'Daily Readings',
                        cachedSnippet.snippet || cachedSnippet.daily_gospel
                    );
                }
            }

            if (window.koinoniaAuthStatus === 'offline-readonly' || (window.navigator && window.navigator.onLine === false)) {
                if (window.FogOfflineCache && typeof window.FogOfflineCache.get === 'function') {
                    const [cachedSnipEntry, cachedLitEntry] = await Promise.all([
                        window.FogOfflineCache.get('/api/readings/snippet').catch(() => null),
                        window.FogOfflineCache.get('/api/liturgical/today').catch(() => null)
                    ]);
                    const snipData = cachedSnipEntry ? cachedSnipEntry.data : null;
                    const litData = cachedLitEntry ? cachedLitEntry.data : null;
                    if (snipData || litData) {
                        const feastTitle = litData && Array.isArray(litData.celebrations) && litData.celebrations[0]
                            ? litData.celebrations[0].title
                            : '';
                        const season = (snipData && (snipData.season || snipData.liturgical_season)) ||
                            (litData && litData.season ? `${String(litData.season).trim()} Time` : 'Daily Readings');
                        const snippet = (snipData && snipData.snippet && !/Click Full Readings|Tap Full Readings/i.test(snipData.snippet))
                            ? snipData.snippet
                            : ((litData && (litData.daily_gospel || litData.gospel)) ||
                                (snipData && snipData.snippet) ||
                                DEFAULT_FALLBACK_VERSE);
                        const meta = feastTitle
                            ? `${feastTitle} · Saved offline for quiet reflection.`
                            : 'Saved offline — take two quiet minutes with God’s Word.';
                        renderDailyManna(season, snippet, meta);
                    }
                }
                state.mannaLoaded = true;
                state.mannaLoadedForDate = todayKey;
                return;
            }

            const [snippetData, liturgicalData] = await Promise.all([
                fetch('/api/readings/snippet', { cache: 'no-store' })
                    .then(r => (r.ok ? r.json() : null))
                    .catch(() => null),
                fetch('/api/liturgical/today', { cache: 'no-store' })
                    .then(r => (r.ok ? r.json() : null))
                    .catch(() => null)
            ]);

            const feastTitle = liturgicalData && Array.isArray(liturgicalData.celebrations) && liturgicalData.celebrations[0]
                ? liturgicalData.celebrations[0].title
                : '';
            const season = (snippetData && (snippetData.season || snippetData.liturgical_season)) ||
                (liturgicalData && liturgicalData.season ? `${String(liturgicalData.season).trim()} Time` : 'Daily Readings');
            const snippet = (snippetData && snippetData.snippet && !/Click Full Readings|Tap Full Readings/i.test(snippetData.snippet))
                ? snippetData.snippet
                : ((liturgicalData && (liturgicalData.daily_gospel || liturgicalData.gospel)) ||
                    (snippetData && snippetData.snippet) ||
                    DEFAULT_FALLBACK_VERSE);
            const meta = feastTitle
                ? `${feastTitle} · Tap Read Full Gospel for today’s scriptures.`
                : 'Take two quiet minutes with today’s Gospel and reflect.';

            renderDailyManna(season, snippet, meta);
            if (snippetData || liturgicalData) {
                writeMannaSessionCache({ season, snippet, meta, snippetData, liturgicalData });
                state.mannaLoaded = true;
                state.mannaLoadedForDate = todayKey;
            }
        } catch (err) {
            if (!sessionCached) {
                renderDailyManna('Daily Readings', DEFAULT_FALLBACK_VERSE);
            }
        } finally {
            state.mannaLoading = false;
        }
    }

    function syncPrayerDoorSummary() {
        if (!document) return;
        const card = document.getElementById('journeyPrayerCard');
        const summaryEl = document.getElementById('fogHomeDoorPrayerSummary');
        const badgeEl = document.getElementById('fogHomeDoorPrayerBadge');
        if (!card || !summaryEl) return;

        const titleEl = card.querySelector('#journeyPrayerTitle');
        const statusPill = card.querySelector('.journey-status-pill');
        const loadingEl = card.querySelector('.journey-loading');

        if (!titleEl && loadingEl) {
            summaryEl.textContent = 'Tap to pray for today’s pal';
            if (badgeEl) {
                badgeEl.textContent = 'Open →';
                badgeEl.classList.remove('fh-door-cta--done');
            }
            return;
        }

        const titleText = titleEl ? titleEl.textContent.trim() : '';
        const statusText = statusPill ? statusPill.textContent.trim() : '';
        const doneToday = /offered today|completed/i.test(statusText);

        let summary = 'Tap to pray for today’s pal';
        if (/^Day\s+\d+\s+of\s+\d+/i.test(titleText)) {
            summary = doneToday
                ? `${titleText} · Completed today`
                : `${titleText} · Tap to pray for today’s pal`;
        } else if (/Completed/i.test(titleText)) {
            summary = `${titleText} · Tap to open`;
        } else if (doneToday) {
            summary = 'Prayer offered today · Keep going';
        } else if (titleText) {
            summary = `${titleText} · Tap to pray for today’s pal`;
        }

        summaryEl.textContent = summary;
        if (badgeEl) {
            badgeEl.textContent = doneToday ? 'Done ✓' : 'Open →';
            badgeEl.classList.toggle('fh-door-cta--done', doneToday);
        }
    }

    function syncGrowthDoorSummary() {
        if (!document) return;
        const card = document.getElementById('journeyGrowthCard');
        const summaryEl = document.getElementById('fogHomeDoorGrowthSummary');
        if (!card || !summaryEl) return;

        const currentPhase = card.querySelector('.journey-phase[data-state="current"] .journey-phase__name');
        const completedCount = card.querySelectorAll('.journey-phase[data-state="completed"]').length;
        const totalPhases = card.querySelectorAll('.journey-phase').length;
        const invitationTitle = card.querySelector('.journey-invitation strong');
        const titleEl = card.querySelector('#journeyGrowthTitle');

        const stageName = currentPhase ? currentPhase.textContent.trim() : '';
        const nextStep = invitationTitle ? invitationTitle.textContent.trim() : '';

        if (stageName && totalPhases > 0) {
            const progressTag = `${completedCount}/${totalPhases} completed`;
            summaryEl.textContent = nextStep
                ? `${stageName} (${progressTag}) · Next: ${nextStep}`
                : `${stageName} · ${progressTag}`;
            return;
        }
        if (titleEl && titleEl.textContent.trim()) {
            summaryEl.textContent = titleEl.textContent.trim();
            return;
        }
        summaryEl.textContent = 'View your current stage & next step';
    }

    function syncUpNextEventsCard() {
        if (!document) return;
        const card = document.getElementById('journeyEventsCard');
        const allLink = document.getElementById('fogHomeAllEventsLink');
        if (!card) return;

        const eventButtons = card.querySelectorAll('.journey-events__list .journey-event');
        const count = eventButtons.length;

        if (allLink) {
            const nextLinkText = count > 0
                ? `See all upcoming events (${count}) →`
                : 'See all events →';
            if (allLink.textContent !== nextLinkText) {
                allLink.textContent = nextLinkText;
            }
        }

        const visibleCount = Math.min(count, 3);
        const arrowsToUpdate = [];
        for (let i = 0; i < visibleCount; i += 1) {
            const arrow = eventButtons[i] && typeof eventButtons[i].querySelector === 'function'
                ? eventButtons[i].querySelector('.journey-event__arrow')
                : null;
            if (arrow && arrow.textContent !== 'Details →') {
                arrowsToUpdate.push(arrow);
            }
        }

        if (arrowsToUpdate.length > 0) {
            state.syncingEventsCard = true;
            try {
                for (let i = 0; i < arrowsToUpdate.length; i += 1) {
                    arrowsToUpdate[i].textContent = 'Details →';
                }
                if (state.eventsObserver && typeof state.eventsObserver.takeRecords === 'function') {
                    state.eventsObserver.takeRecords();
                }
            } finally {
                Promise.resolve().then(() => {
                    state.syncingEventsCard = false;
                });
            }
        }
    }

    function renderLeaderShortcuts() {
        if (!document) return;
        const strip = document.getElementById('fogHomeLeaderStrip');
        const pillsHost = document.getElementById('fogHomeLeaderPills');
        const countEl = document.getElementById('fogHomeLeaderCount');
        const toggleBtn = document.getElementById('fogHomeLeaderToggle');
        const bodyEl = document.getElementById('fogHomeLeaderBody');
        if (!strip || !pillsHost) return;

        const shortcuts = getAuthorizedLeaderShortcuts(window);
        if (shortcuts.length === 0) {
            strip.hidden = true;
            pillsHost.innerHTML = '';
            if (countEl) countEl.textContent = '0';
            if (toggleBtn) toggleBtn.setAttribute('aria-expanded', 'false');
            if (bodyEl) bodyEl.hidden = true;
            return;
        }

        strip.hidden = false;
        if (countEl) countEl.textContent = String(shortcuts.length);
        pillsHost.innerHTML = shortcuts.map(item => `
            <button type="button" class="fh-leader-pill" data-home-leader="${escapeHtml(item.key)}">
                <span aria-hidden="true">${escapeHtml(item.icon)}</span>
                <span>${escapeHtml(item.label)}</span>
            </button>
        `).join('');
    }

    function scheduleLeaderRefresh() {
        if (state.leaderRefreshTimer) {
            clearTimeout(state.leaderRefreshTimer);
        }
        state.leaderRefreshTimer = setTimeout(() => {
            state.leaderRefreshTimer = null;
            renderLeaderShortcuts();
        }, 120);
    }

    function setBodySheetState(isOpen) {
        if (!document || !document.body) return;
        document.body.classList.toggle('fh-sheet-open', isOpen);
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            const otherModalOpen = Boolean(
                document.querySelector('.modal.active, #myCheckinQrModal.active')
            );
            if (!otherModalOpen) {
                document.body.style.overflow = '';
            }
        }
    }

    function openDoorSheet(doorKey) {
        if (!document || !doorKey) return;
        closeAllDoorSheets();

        const trigger = document.querySelector(`[data-home-door="${doorKey}"]`);
        const sheet = document.querySelector(`[data-home-sheet="${doorKey}"]`);
        if (!sheet) return;

        sheet.hidden = false;
        sheet.classList.add('active');
        if (trigger) trigger.setAttribute('aria-expanded', 'true');
        state.activeSheet = doorKey;
        setBodySheetState(true);

        const closeBtn = sheet.querySelector('.fh-sheet-close');
        if (closeBtn && typeof closeBtn.focus === 'function') {
            try { closeBtn.focus(); } catch (err) {}
        }
    }

    function closeDoorSheet(doorKey) {
        if (!document || !doorKey) return;
        const trigger = document.querySelector(`[data-home-door="${doorKey}"]`);
        const sheet = document.querySelector(`[data-home-sheet="${doorKey}"]`);
        if (sheet) {
            sheet.classList.remove('active');
            sheet.hidden = true;
        }
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (state.activeSheet === doorKey) {
            state.activeSheet = null;
        }
        if (!state.activeSheet) {
            setBodySheetState(false);
        }
    }

    function closeAllDoorSheets() {
        if (!document) return;
        document.querySelectorAll('[data-home-sheet]').forEach(sheet => {
            sheet.classList.remove('active');
            sheet.hidden = true;
        });
        document.querySelectorAll('[data-home-door]').forEach(btn => {
            btn.setAttribute('aria-expanded', 'false');
        });
        state.activeSheet = null;
        setBodySheetState(false);
    }

    function toggleLeaderTools() {
        if (!document) return;
        const toggleBtn = document.getElementById('fogHomeLeaderToggle');
        const bodyEl = document.getElementById('fogHomeLeaderBody');
        if (!toggleBtn || !bodyEl) return;
        const willOpen = bodyEl.hidden;
        bodyEl.hidden = !willOpen;
        toggleBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    }

    function openCheckinQrFromHome() {
        if (window.FogProfileForms && typeof window.FogProfileForms.openMyCheckinQrModal === 'function') {
            window.FogProfileForms.openMyCheckinQrModal();
            return;
        }
        const modal = document.getElementById('myCheckinQrModal');
        if (modal) {
            modal.classList.add('active');
            document.body.style.overflow = 'hidden';
        }
    }

    function navigateCommunityShortcut(target) {
        closeAllDoorSheets();

        if (target === 'profile') {
            if (typeof window.switchTab === 'function') {
                window.switchTab('profileTab');
            } else if (typeof window.hubNavTo === 'function') {
                window.hubNavTo('profile');
            }
            return;
        }

        if (target === 'events') {
            if (typeof window.hubNavTo === 'function') {
                window.hubNavTo('events');
            } else if (typeof window.switchTab === 'function') {
                window.switchTab('eventsTab');
            }
            return;
        }

        if (target === 'prayer-wall') {
            if (typeof window.switchTab === 'function') {
                window.switchTab('discipleshipTab');
            }
            setTimeout(() => {
                if (typeof window.switchGrowthSubTab === 'function') {
                    window.switchGrowthSubTab('Prayer');
                }
                const wallBtn = document.getElementById('prayerWallTabButton');
                if (wallBtn && typeof wallBtn.click === 'function') {
                    wallBtn.click();
                }
            }, 90);
            return;
        }

        if (target === 'forms') {
            if (canManageForms(window)) {
                if (window.FogForms && typeof window.FogForms.openLeaderWorkspace === 'function') {
                    window.FogForms.openLeaderWorkspace();
                    return;
                }
                if (typeof window.switchTab === 'function') {
                    window.switchTab('fogFormsTab');
                    return;
                }
            }
            if (typeof window.switchTab === 'function') {
                window.switchTab('profileTab');
                setTimeout(() => {
                    const formsCard = document.getElementById('myFormsRespondedCard');
                    if (formsCard && typeof formsCard.scrollIntoView === 'function') {
                        try { formsCard.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (err) {}
                    }
                }, 140);
            }
            return;
        }

        if (target === 'arcade') {
            if (typeof window.hubNavTo === 'function') {
                window.hubNavTo('arcade');
            } else {
                window.location.href = '/?faith=quest';
            }
            return;
        }

        if (target === 'faq') {
            window.location.href = '/faq/';
        }
    }

    function openLeaderShortcut(leaderKey) {
        closeAllDoorSheets();

        if (leaderKey === 'embercare') {
            if (window.EmberCare && typeof window.EmberCare.openWorkspace === 'function') {
                window.EmberCare.openWorkspace();
            } else if (typeof window.switchTab === 'function') {
                window.switchTab('embercareTab');
            }
            return;
        }

        if (leaderKey === 'facilitator-hub') {
            if (window.FacilitatorHub && typeof window.FacilitatorHub.openWorkspace === 'function') {
                window.FacilitatorHub.openWorkspace();
            } else if (typeof window.switchTab === 'function') {
                window.switchTab('facilitatorHubTab');
            }
            return;
        }

        if (leaderKey === 'fog-equip') {
            if (window.FogEquip && typeof window.FogEquip.openWorkspace === 'function') {
                window.FogEquip.openWorkspace();
            } else if (typeof window.switchTab === 'function') {
                window.switchTab('fogEquipTab');
            }
            return;
        }

        if (leaderKey === 'silas-ai') {
            if (typeof window.switchTab === 'function') {
                window.switchTab('aiAssistantTab');
            }
        }
    }

    function bindDelegatedEvents() {
        if (!document) return;

        document.addEventListener('click', (evt) => {
            const target = evt.target;
            if (!target || typeof target.closest !== 'function') return;

            // Backdrop click closes active scroll-safe door sheet
            if (target.hasAttribute && target.hasAttribute('data-home-sheet')) {
                const key = target.getAttribute('data-home-sheet');
                if (key) closeDoorSheet(key);
                return;
            }

            const doorBtn = target.closest('[data-home-door]');
            if (doorBtn) {
                evt.preventDefault();
                const doorKey = doorBtn.getAttribute('data-home-door');
                if (state.activeSheet === doorKey) {
                    closeDoorSheet(doorKey);
                } else {
                    openDoorSheet(doorKey);
                }
                return;
            }

            const actionBtn = target.closest('[data-home-action]');
            if (actionBtn) {
                evt.preventDefault();
                const action = actionBtn.getAttribute('data-home-action');
                if (action === 'close-sheet') {
                    const sheetKey = actionBtn.getAttribute('data-home-sheet-target');
                    if (sheetKey) closeDoorSheet(sheetKey);
                    else closeAllDoorSheets();
                } else if (action === 'open-checkin-qr') {
                    openCheckinQrFromHome();
                } else if (action === 'open-points') {
                    closeAllDoorSheets();
                    if (typeof window.switchTab === 'function') {
                        window.switchTab('profileTab');
                    }
                } else if (action === 'open-readings') {
                    if (typeof window.openLiturgicalReadings === 'function') {
                        window.openLiturgicalReadings();
                    } else if (typeof window.switchTab === 'function') {
                        window.switchTab('discipleshipTab');
                    }
                } else if (action === 'open-journal') {
                    closeAllDoorSheets();
                    if (typeof window.switchTab === 'function') {
                        window.switchTab('discipleshipTab');
                    }
                    setTimeout(() => {
                        if (typeof window.switchGrowthSubTab === 'function') {
                            window.switchGrowthSubTab('Journal');
                        }
                    }, 120);
                } else if (action === 'toggle-leader-tools') {
                    toggleLeaderTools();
                }
                return;
            }

            const navBtn = target.closest('[data-home-nav]');
            if (navBtn) {
                const navTarget = navBtn.getAttribute('data-home-nav');
                if (navTarget === 'faq' && navBtn.tagName === 'A') {
                    // Allow native anchor navigation to /faq/
                    return;
                }
                evt.preventDefault();
                navigateCommunityShortcut(navTarget);
                return;
            }

            const leaderBtn = target.closest('[data-home-leader]');
            if (leaderBtn) {
                evt.preventDefault();
                const leaderKey = leaderBtn.getAttribute('data-home-leader');
                if (leaderKey) openLeaderShortcut(leaderKey);
            }
        });

        document.addEventListener('keydown', (evt) => {
            if (evt.key !== 'Escape' || !state.activeSheet) return;
            // Respect higher-layer prayer/commitment modals before closing our sheet
            const dailyPrayerModal = document.getElementById('dailyCovenantPrayerModal');
            if (dailyPrayerModal && dailyPrayerModal.style.display === 'flex') return;
            const activeModal = document.querySelector('.modal.active');
            if (activeModal) return;

            evt.preventDefault();
            closeAllDoorSheets();
        });
    }

    function debounceHomeSync(fn, delayMs) {
        const wait = typeof delayMs === 'number' && delayMs >= 0 ? delayMs : 60;
        let timerId = null;
        return function () {
            if (timerId !== null) clearTimeout(timerId);
            timerId = setTimeout(() => {
                timerId = null;
                fn();
            }, wait);
        };
    }

    function observeUnderlyingHomeWidgets() {
        if (!document || typeof MutationObserver !== 'function') return;

        const homeTab = document.getElementById('pulseDashboardTab');
        if (homeTab) {
            const homeTabObserver = new MutationObserver(() => syncHomeActiveState());
            homeTabObserver.observe(homeTab, { attributes: true, attributeFilter: ['class', 'style'] });
        }

        const greetingEl = document.getElementById('journeyHomeGreeting');
        if (greetingEl) {
            const greetObserver = new MutationObserver(() => syncGreeting());
            greetObserver.observe(greetingEl, { childList: true, characterData: true, subtree: true });
        }

        const prayerCard = document.getElementById('journeyPrayerCard');
        if (prayerCard) {
            const debouncedPrayerSync = debounceHomeSync(syncPrayerDoorSummary, 60);
            const prayerObserver = new MutationObserver(debouncedPrayerSync);
            prayerObserver.observe(prayerCard, { childList: true, characterData: true, subtree: true });
        }

        const growthCard = document.getElementById('journeyGrowthCard');
        if (growthCard) {
            const debouncedGrowthSync = debounceHomeSync(syncGrowthDoorSummary, 60);
            const growthObserver = new MutationObserver(debouncedGrowthSync);
            growthObserver.observe(growthCard, { childList: true, characterData: true, subtree: true });
        }

        const eventsCard = document.getElementById('journeyEventsCard');
        if (eventsCard) {
            const debouncedEventsSync = debounceHomeSync(syncUpNextEventsCard, 60);
            const eventsObserver = new MutationObserver(() => {
                if (state.syncingEventsCard) return;
                debouncedEventsSync();
            });
            state.eventsObserver = eventsObserver;
            eventsObserver.observe(eventsCard, { childList: true, subtree: true });
        }

        const pointsEl = document.getElementById('myPointsValue');
        if (pointsEl) {
            const debouncedPointsSync = debounceHomeSync(() => {
                const parsed = Number(String(pointsEl.textContent || '').replace(/[^\d.-]/g, ''));
                if (Number.isFinite(parsed)) updatePointsDisplay(parsed);
            }, 60);
            const pointsObserver = new MutationObserver(debouncedPointsSync);
            pointsObserver.observe(pointsEl, { childList: true, characterData: true, subtree: true });
        }

        const sidebarNav = document.getElementById('sidebarNav');
        if (sidebarNav) {
            const sidebarObserver = new MutationObserver(() => scheduleLeaderRefresh());
            sidebarObserver.observe(sidebarNav, { childList: true });
        }
    }

    function wrapSwitchTab() {
        if (typeof window.switchTab !== 'function' || window.switchTab._fogHomeWrapped) return;
        const origSwitchTab = window.switchTab;
        const wrapped = function (tabId) {
            if (tabId !== 'pulseDashboardTab' && state.activeSheet) {
                closeAllDoorSheets();
            }
            if (tabId !== 'pulseDashboardTab' && window.FogHomeSpotlight && typeof window.FogHomeSpotlight.stopAutoAdvance === 'function') {
                window.FogHomeSpotlight.stopAutoAdvance();
            }
            const res = origSwitchTab.apply(this, arguments);
            syncHomeActiveState();
            if (res && typeof res.then === 'function') {
                res.then(() => syncHomeActiveState(), () => syncHomeActiveState());
            }
            if (tabId === 'pulseDashboardTab') {
                if (window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
                    void window.FogHomeSpotlight.refresh({ force: false });
                }
                setTimeout(() => {
                    syncHomeActiveState();
                    syncGreeting();
                    syncPrayerDoorSummary();
                    syncGrowthDoorSummary();
                    syncUpNextEventsCard();
                    renderLeaderShortcuts();
                    void syncHomePoints(false);
                    void loadHomeDailyManna(false);
                    if (window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
                        void window.FogHomeSpotlight.refresh({ force: false });
                    }
                }, 40);
            }
            return res;
        };
        wrapped._fogHomeWrapped = true;
        window.switchTab = wrapped;
    }

    function refreshAll() {
        syncHomeActiveState();
        syncGreeting();
        syncPrayerDoorSummary();
        syncGrowthDoorSummary();
        syncUpNextEventsCard();
        renderLeaderShortcuts();
        void syncHomePoints(false);
        void loadHomeDailyManna(false);
        if (window.FogHomeSpotlight && typeof window.FogHomeSpotlight.refresh === 'function') {
            void window.FogHomeSpotlight.refresh({ force: false });
        }
    }

    function init() {
        if (!document || state.initialized) return;
        state.initialized = true;

        closeAllDoorSheets();
        bindDelegatedEvents();
        observeUnderlyingHomeWidgets();
        wrapSwitchTab();
        refreshAll();

        if (typeof window.loadDailyManna !== 'function') {
            window.loadDailyManna = (force) => loadHomeDailyManna(Boolean(force));
        }

        Promise.resolve(window.authReady)
            .catch(() => null)
            .finally(() => {
                wrapSwitchTab();
                refreshAll();
                setTimeout(renderLeaderShortcuts, 600);
            });

        window.addEventListener('online', () => {
            void loadHomeDailyManna(true);
            void syncHomePoints(true);
        });
    }

    const publicApi = {
        escapeHtml,
        getManilaHour,
        getManilaGreetingPrefix,
        getManilaDateKey,
        formatManilaDateEyebrow,
        getMannaSessionCacheKey,
        formatManilaGreeting,
        getAuthorizedLeaderShortcuts,
        syncDateEyebrow,
        syncHomeActiveState,
        syncUpNextEventsCard,
        openDoorSheet,
        closeDoorSheet,
        closeAllDoorSheets,
        refreshAll,
        loadHomeDailyManna,
        renderLeaderShortcuts,
        init
    };

    if (document) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', init, { once: true });
        } else {
            init();
        }
    }

    return publicApi;
});
