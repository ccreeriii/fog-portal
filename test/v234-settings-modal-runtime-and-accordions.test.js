'use strict';

/**
 * FOG Portal v234 — Koinonia Settings Modal Runtime Proof, Collapsible Accordions,
 * Leader Controls Async Hydration, Empty-Backdrop Prevention, CSS Guardrails &
 * fog-portal-v240 / fog-portal-media-v240 Full Parity
 *
 * test/v234-settings-modal-runtime-and-accordions.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const sqlite3 = require('sqlite3');

const ROOT = path.resolve(__dirname, '..');
const { initEmberHavenSchema } = require(path.join(ROOT, 'lib', 'ember-haven-schema'));
const { initKoinoniaSchema } = require(path.join(ROOT, 'lib', 'koinonia-schema'));
const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require(path.join(ROOT, 'lib', 'help-faq'));

function stripEsm(source) {
    const bodyStart = source.indexOf('const TREE_STAGE_THRESHOLDS =');
    assert.ok(bodyStart > 0, 'ember-haven-3d.js must define TREE_STAGE_THRESHOLDS after imports');
    return source.slice(bodyStart);
}

/**
 * Realistic lightweight DOM mock for #ehSettingsModal that parses rendered HTML
 * for `<details ... data-eh-settings-accordion="...">`, supports toggling `.open`,
 * tracks exact write ordering of `innerHTML` vs `hidden`, and answers `querySelector`
 * / `querySelectorAll`.
 */
function createSettingsSheetMock() {
    let htmlValue = '';
    let hiddenValue = true;
    let classNameValue = 'eh-sheet-backdrop';
    let parsedDetails = [];
    const writeLog = [];

    function parseAccordionsFromHtml(markup) {
        const list = [];
        const re = /<details\b([^>]*)>/gi;
        let match;
        while ((match = re.exec(markup)) !== null) {
            const attrs = match[1] || '';
            const keyMatch = attrs.match(/data-eh-settings-accordion="([^"]+)"/i);
            if (!keyMatch) continue;
            const key = keyMatch[1];
            const isOpen = /\bopen(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=\s|$)/i.test(attrs);
            const node = {
                tagName: 'DETAILS',
                open: isOpen,
                _attrs: {
                    'data-eh-settings-accordion': key,
                    ...(isOpen ? { open: '' } : {})
                },
                getAttribute(name) {
                    return Object.prototype.hasOwnProperty.call(this._attrs, name) ? this._attrs[name] : null;
                },
                hasAttribute(name) {
                    if (name === 'open') return Boolean(this.open);
                    return Object.prototype.hasOwnProperty.call(this._attrs, name);
                },
                setAttribute(name, val) {
                    this._attrs[name] = String(val);
                    if (name === 'open') this.open = true;
                },
                removeAttribute(name) {
                    delete this._attrs[name];
                    if (name === 'open') this.open = false;
                }
            };
            list.push(node);
        }
        return list;
    }

    const sheetEl = {
        get className() {
            return classNameValue;
        },
        set className(val) {
            classNameValue = String(val || '');
            writeLog.push({ op: 'className', value: classNameValue });
        },
        get innerHTML() {
            return htmlValue;
        },
        set innerHTML(val) {
            htmlValue = String(val || '');
            parsedDetails = parseAccordionsFromHtml(htmlValue);
            writeLog.push({ op: 'innerHTML', length: htmlValue.length, hasSettingsModal: htmlValue.includes('id="ehSettingsModal"') });
        },
        get hidden() {
            return hiddenValue;
        },
        set hidden(val) {
            hiddenValue = Boolean(val);
            writeLog.push({
                op: 'hidden',
                value: hiddenValue,
                innerHtmlLengthAtHideToggle: htmlValue.length
            });
        },
        querySelector(sel) {
            if (sel === '#ehSettingsModal') {
                return htmlValue.includes('id="ehSettingsModal"') ? { id: 'ehSettingsModal' } : null;
            }
            if (sel === '[data-eh-settings-leader="1"]') {
                return htmlValue.includes('data-eh-settings-leader="1"') ? { id: 'leaderCard' } : null;
            }
            if (sel === '[data-eh-open-leader-settings="1"]') {
                return htmlValue.includes('data-eh-open-leader-settings="1"') ? { id: 'leaderBtn' } : null;
            }
            if (sel === '[data-eh-toggle-hide-badges="1"]') {
                return htmlValue.includes('data-eh-toggle-hide-badges="1"') ? { id: 'hideBadges' } : null;
            }
            if (sel === '[data-eh-settings-guest-name="1"]') {
                return htmlValue.includes('data-eh-settings-guest-name="1"') ? { id: 'guestName' } : null;
            }
            if (sel === '[data-eh-settings-member-alias="1"]') {
                return htmlValue.includes('data-eh-settings-member-alias="1"') ? { id: 'memberAlias' } : null;
            }
            if (sel === '[data-eh-settings-tester="1"]') {
                return htmlValue.includes('data-eh-settings-tester="1"') ? { id: 'testerCard' } : null;
            }
            return null;
        },
        querySelectorAll(sel) {
            if (!htmlValue.includes('id="ehSettingsModal"')) return [];
            if (sel === '#ehSettingsModal details[data-eh-settings-accordion]') {
                return [...parsedDetails];
            }
            if (sel === '#ehSettingsModal details[open][data-eh-settings-accordion]') {
                return parsedDetails.filter((d) => d.open);
            }
            return [];
        },
        getAccordions() {
            return [...parsedDetails];
        },
        getWriteLog() {
            return [...writeLog];
        },
        clearWriteLog() {
            writeLog.length = 0;
        }
    };

    return sheetEl;
}

function loadRealEmberHavenEngine({ fetchImpl } = {}) {
    const ehSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const store = new Map();
    const localStorageMock = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); }
    };
    const mockWindow = {
        innerWidth: 1280,
        innerHeight: 800,
        devicePixelRatio: 1,
        location: { pathname: '/', search: '', hash: '' },
        KoinoniaAvatar: {
            getRobeHex: (color) => (color === 'ocean-teal' ? '#0D9488' : '#EA580C')
        },
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const mockDocument = {
        hidden: false,
        body: { classList: { add: () => {}, remove: () => {} }, appendChild: () => {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        createElement: () => ({
            className: '',
            hidden: false,
            innerHTML: '',
            style: {},
            setAttribute: () => {},
            querySelector: () => null,
            querySelectorAll: () => [],
            appendChild: () => {}
        }),
        addEventListener: () => {},
        removeEventListener: () => {}
    };
    const noop = () => {};
    const sandbox = {
        window: mockWindow,
        globalThis: mockWindow,
        document: mockDocument,
        localStorage: localStorageMock,
        navigator: { onLine: true, userAgent: 'NodeTest' },
        performance: { now: () => Date.now() },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: noop,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
        fetch: fetchImpl || (async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) })),
        THREE: {},
        ALPHA_YOUTH_CHAPTERS_FALLBACK: [],
        DEFAULT_ARCHIPELAGO_PLACES: [],
        PUBLIC_GENERAL_DISTRICTS: [],
        CAMPFIRE_SEAT_COUNT: 12,
        CAMERA_MIN_RADIUS: 8,
        CAMERA_MAX_RADIUS: 34,
        ISLAND_WALK_RADIUS: 18,
        formatAvatarFirstName: (raw) => {
            const cleaned = String(raw || 'Explorer').trim().split(/\s+/)[0] || 'Explorer';
            return cleaned.slice(0, 8);
        },
        Math, Date, Number, String, Boolean, Array, Object, Map, Set, JSON, Promise, RegExp, Error, console
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(
        `(() => {\n${stripEsm(ehSrc)}\nglobalThis.__EH__ = EmberHavenEngine;\n})();`,
        ctx,
        { filename: 'ember-haven-3d.v234.vm.js' }
    );
    return {
        engine: mockWindow.__EH__,
        localStorageMock
    };
}

function createJsonResponse(payload, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload
    };
}

function allSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows || [])));
    });
}

function runSql(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, (err) => (err ? reject(err) : resolve()));
    });
}

function closeDb(db) {
    return new Promise((resolve) => db.close(() => resolve()));
}

// ============================================================================
// 1. REAL RUNTIME EXECUTION PROOF (Node VM)
// ============================================================================
test('v234 — 1. Real Runtime Execution (Node VM): Member partial state, Authorized Leader async hydration & Guest actor', async (t) => {
    await t.test('1a. Member with partially uninitialized state opens #ehSettingsModal with zero errors, closed accordions & safe backdrop ordering', async () => {
        const fetchUrls = [];
        const { engine } = loadRealEmberHavenEngine({
            fetchImpl: async (url) => {
                fetchUrls.push(String(url));
                if (String(url).includes('/api/koinonia/preferences')) {
                    return createJsonResponse({
                        ok: true,
                        preferences: { incognito_mode: 0, share_first_name_only: 1, koinonia_alias: 'Blaze7' }
                    });
                }
                if (String(url).includes('/api/koinonia/settings/features')) {
                    return createJsonResponse({
                        ok: true,
                        features: {},
                        canManageFeatures: false,
                        canPreviewFeatures: false,
                        canModerateIgns: false,
                        canSubmitFeedback: false
                    });
                }
                return createJsonResponse({ ok: true });
            }
        });

        const sheetEl = createSettingsSheetMock();
        engine.sheetEl = sheetEl;
        engine.hudEl = null;
        engine.isOpenFlag = true;
        engine.renderHUD = () => {};
        engine.syncTorchLabsFeedbackFab = () => {};
        engine.syncLeaderOnlinePill = () => {};
        // Deliberately uninitialize state slices that previously risked TypeError/ReferenceError
        engine.peerInboxState = null;
        engine.avatarState = null;
        engine.mirrorState = null;
        engine.preferencesState = null;
        engine.hudState = null;
        engine.greetState = null;
        engine.uiPrefs = null;
        engine.publicModeState = { actorMode: 'member', worldMode: 'member' };

        assert.doesNotThrow(() => {
            engine.openSettingsModal();
        }, 'openSettingsModal must not throw even with partially uninitialized state');

        assert.equal(sheetEl.hidden, false, 'sheetEl must be visible after openSettingsModal()');
        assert.ok(sheetEl.querySelector('#ehSettingsModal'), '#ehSettingsModal must be rendered inside sheetEl');
        assert.ok(sheetEl.querySelector('[data-eh-settings-member-alias="1"]'), 'Member alias accordion must render');
        assert.equal(sheetEl.querySelector('[data-eh-toggle-hide-badges="1"]'), null, 'Member Hide My Badges switch stays hidden when Leader allowHideBadges policy is default OFF (v235)');
        assert.equal(sheetEl.querySelector('[data-eh-settings-leader="1"]'), null, 'Regular member must not see Leader Controls');

        // Verify ALL settings accordions start CLOSED by default
        const accordions = sheetEl.getAccordions();
        assert.ok(accordions.length >= 7, `Expected >= 7 settings accordions for member, got ${accordions.length}`);
        for (const acc of accordions) {
            assert.equal(acc.open, false, `Accordion "${acc.getAttribute('data-eh-settings-accordion')}" must start closed`);
        }

        // Verify innerHTML was written BEFORE sheetEl.hidden flipped to false (no empty-backdrop trap)
        const log = sheetEl.getWriteLog();
        const firstHtmlIdx = log.findIndex((e) => e.op === 'innerHTML' && e.hasSettingsModal);
        const firstUnhideIdx = log.findIndex((e) => e.op === 'hidden' && e.value === false);
        assert.ok(firstHtmlIdx >= 0, 'sheetEl.innerHTML must be populated with #ehSettingsModal');
        assert.ok(firstUnhideIdx > firstHtmlIdx, 'sheetEl.hidden = false must happen AFTER sheetEl.innerHTML is populated');
        assert.ok(log[firstUnhideIdx].innerHtmlLengthAtHideToggle > 200, 'sheetEl must never unhide while empty');

        // Wait for async hydration microtasks to settle cleanly without throwing
        await new Promise((r) => setTimeout(r, 25));
        assert.ok(sheetEl.querySelector('#ehSettingsModal'), '#ehSettingsModal must remain open after async fetches settle');
    });

    await t.test('1b. Authorized Leader / Superadmin hydrates async permissions, reveals expanded Leader Controls & preserves open accordions', async () => {
        let resolveFeatures;
        let resolveMirror;
        let resolveCampaign;
        const featuresPromise = new Promise((r) => { resolveFeatures = r; });
        const mirrorPromise = new Promise((r) => { resolveMirror = r; });
        const campaignPromise = new Promise((r) => { resolveCampaign = r; });

        const calledUrls = [];
        const { engine } = loadRealEmberHavenEngine({
            fetchImpl: async (url) => {
                const u = String(url);
                calledUrls.push(u);
                if (u.includes('/api/koinonia/preferences')) {
                    return createJsonResponse({
                        ok: true,
                        preferences: { incognito_mode: 1, share_first_name_only: 1, koinonia_alias: 'Shep1' }
                    });
                }
                if (u.includes('/api/koinonia/settings/features')) {
                    return featuresPromise;
                }
                if (u.includes('/api/koinonia/mirror')) {
                    return mirrorPromise;
                }
                if (u.includes('/api/ember-haven/campaign')) {
                    return campaignPromise;
                }
                return createJsonResponse({ ok: true });
            }
        });

        const sheetEl = createSettingsSheetMock();
        engine.sheetEl = sheetEl;
        engine.isOpenFlag = true;
        engine.renderHUD = () => {};
        engine.syncTorchLabsFeedbackFab = () => {};
        engine.syncLeaderOnlinePill = () => {};
        engine.publicModeState = { actorMode: 'member', worldMode: 'member' };
        // Start with unhydrated leader flags (simulating user tapping gear immediately on load)
        engine.featureAccessState = { loaded: false, canManageFeatures: false, canModerateIgns: false, canSubmitFeedback: false };
        engine.mirrorState = { loading: false, loaded: false, data: null };
        engine.campaignState = { loading: false, loaded: false, canManagePacing: false, settings: { openAll: false, unlockedUpTo: 10 } };
        engine.placesState = { loading: false, loaded: false, canManagePlaces: false, places: [] };

        engine.openSettingsModal();

        assert.equal(sheetEl.hidden, false, 'Leader sheetEl must open immediately');
        assert.ok(sheetEl.querySelector('#ehSettingsModal'), '#ehSettingsModal must render before async hydration completes');
        assert.equal(sheetEl.querySelector('[data-eh-settings-leader="1"]'), null, 'Leader card not yet shown prior to permission hydration');

        // User expands the Privacy accordion before async leader hydration finishes
        const privacyAccBefore = sheetEl.getAccordions().find((d) => d.getAttribute('data-eh-settings-accordion') === 'privacy');
        assert.ok(privacyAccBefore, 'Privacy accordion must exist');
        assert.equal(privacyAccBefore.open, false, 'Privacy accordion must start closed');
        privacyAccBefore.open = true;

        // Resolve async backend responses granting Superadmin/Leader rights + Test Crew feedback
        resolveFeatures(createJsonResponse({
            ok: true,
            features: {},
            catalog: [],
            canManageFeatures: true,
            canPreviewFeatures: true,
            canModerateIgns: true,
            canSubmitFeedback: true,
            accessMode: 'open',
            guestModeEnabled: true,
            canEnterKoinonia: true,
            canViewOnlineRoster: true
        }));
        resolveMirror(createJsonResponse({
            ok: true,
            screenTime: { canManageSettings: true, enabled: true },
            preferences: { incognito_mode: 1, share_first_name_only: 1 }
        }));
        resolveCampaign(createJsonResponse({
            ok: true,
            canManagePacing: true,
            settings: { openAll: true, unlockedUpTo: 10 },
            chapters: []
        }));

        await new Promise((r) => setTimeout(r, 30));

        // Verify real leader hydration endpoints were called
        assert.ok(calledUrls.some((u) => u.includes('/api/koinonia/settings/features')), 'openSettingsModal must hydrate /api/koinonia/settings/features via fetchFeatureAccessConfig');
        assert.ok(calledUrls.some((u) => u.includes('/api/koinonia/mirror')), 'openSettingsModal must hydrate /api/koinonia/mirror via fetchMirrorData');
        assert.ok(calledUrls.some((u) => u.includes('/api/ember-haven/campaign')), 'openSettingsModal must hydrate /api/ember-haven/campaign via fetchCampaignData');

        // Verify Leader Controls card appeared and is expanded (not inside a <details>), right below the accordions
        assert.ok(sheetEl.querySelector('[data-eh-settings-leader="1"]'), 'Leader Controls card must render after hydration');
        assert.ok(sheetEl.querySelector('[data-eh-open-leader-settings="1"]'), 'Open Leader Controls button must be visible');
        assert.ok(sheetEl.querySelector('[data-eh-settings-tester="1"]'), 'Test Crew Feedback accordion must render when canSubmitFeedback is true');

        const lastDetailsCloseIdx = sheetEl.innerHTML.lastIndexOf('</details>');
        const leaderCardIdx = sheetEl.innerHTML.indexOf('data-eh-settings-leader="1"');
        assert.ok(lastDetailsCloseIdx > 0 && leaderCardIdx > lastDetailsCloseIdx, 'Expanded Leader Controls card must appear directly below the collapsible accordions');

        // Verify user's open Privacy accordion stayed open while all other accordions stayed closed
        const accordionsAfter = sheetEl.getAccordions();
        const privacyAfter = accordionsAfter.find((d) => d.getAttribute('data-eh-settings-accordion') === 'privacy');
        assert.equal(privacyAfter && privacyAfter.open, true, 'Open Privacy accordion must be preserved across async leader re-render');
        for (const acc of accordionsAfter) {
            const key = acc.getAttribute('data-eh-settings-accordion');
            if (key !== 'privacy') {
                assert.equal(acc.open, false, `Non-opened accordion "${key}" must remain closed after re-render`);
            }
        }
    });

    await t.test('1c. Guest actor opens #ehSettingsModal cleanly without Hide My Badges, with Guest nickname accordion, and supports reopen', async () => {
        const calledUrls = [];
        const { engine } = loadRealEmberHavenEngine({
            fetchImpl: async (url) => {
                calledUrls.push(String(url));
                return createJsonResponse({ ok: false }, 401);
            }
        });

        const sheetEl = createSettingsSheetMock();
        engine.sheetEl = sheetEl;
        engine.isOpenFlag = true;
        engine.renderHUD = () => {};
        engine.publicModeState = {
            active: true,
            worldMode: 'public',
            actorMode: 'guest',
            profile: { displayName: 'Sunny' }
        };

        assert.doesNotThrow(() => {
            engine.openSettingsModal();
        }, 'Guest openSettingsModal must not throw ReferenceError or TypeError');

        assert.equal(sheetEl.hidden, false, 'Guest sheetEl must be visible');
        assert.ok(sheetEl.querySelector('#ehSettingsModal'), 'Guest #ehSettingsModal must render');
        assert.ok(sheetEl.querySelector('[data-eh-settings-guest-name="1"]'), 'Guest Island Nickname accordion must render');
        assert.ok(sheetEl.innerHTML.includes('value="Sunny"'), 'Guest nickname input must prefill display name');
        assert.equal(sheetEl.querySelector('[data-eh-toggle-hide-badges="1"]'), null, 'Guest must NOT render Hide My Badges toggle');
        assert.equal(sheetEl.querySelector('[data-eh-settings-leader="1"]'), null, 'Guest must NOT render Leader Controls');

        // Verify Guest did not call member-only leader hydration endpoints
        await new Promise((r) => setTimeout(r, 20));
        assert.equal(calledUrls.some((u) => u.includes('/api/koinonia/settings/features')), false, 'Guest must not call /api/koinonia/settings/features');
        assert.equal(calledUrls.some((u) => u.includes('/api/koinonia/mirror')), false, 'Guest must not call /api/koinonia/mirror');

        // Close and reopen cleanly
        engine.closeSheet(true);
        assert.equal(sheetEl.hidden, true, 'closeSheet must hide sheetEl');
        assert.equal(sheetEl.innerHTML, '', 'closeSheet must clear innerHTML');

        sheetEl.clearWriteLog();
        engine.openSettingsModal();
        assert.equal(sheetEl.hidden, false, 'Reopening Settings must unhide sheetEl');
        assert.ok(sheetEl.querySelector('#ehSettingsModal'), 'Reopening Settings must re-render #ehSettingsModal');
        const reopenLog = sheetEl.getWriteLog();
        const reopenHtmlIdx = reopenLog.findIndex((e) => e.op === 'innerHTML' && e.hasSettingsModal);
        const reopenUnhideIdx = reopenLog.findIndex((e) => e.op === 'hidden' && e.value === false);
        assert.ok(reopenUnhideIdx > reopenHtmlIdx, 'Reopening Settings must still write innerHTML before unhiding');
    });
});

// ============================================================================
// 2. CSS, BACKDROP ORDERING, STATIC SAFETY & FULL v234 PARITY PROOF
// ============================================================================
test('v234 — 2. CSS Accordions, Backdrop Ordering, Zero isGuest/Method Mismatches, Exact 3 Obby Imports, Exact 31 Tables & v234 Parity', async () => {
    const ehJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'ember-haven-3d.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');
    const obbyJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'koinonia-obby-core.js'), 'utf8');
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');

    // 2A. Static inspection of openSettingsModal() & renderSettingsModal()
    const openIdx = ehJs.indexOf('    openSettingsModal() {');
    const renderIdx = ehJs.indexOf('    renderSettingsModal() {');
    const avatarSectionIdx = ehJs.indexOf('    getKoinoniaAvatarHelper() {');
    assert.ok(openIdx > 0 && renderIdx > openIdx && avatarSectionIdx > renderIdx, 'Must locate openSettingsModal and renderSettingsModal cleanly');

    const openFnSrc = ehJs.slice(openIdx, renderIdx);
    const renderFnSrc = ehJs.slice(renderIdx, avatarSectionIdx);

    // Zero ReferenceError-prone bare `isGuest` mismatches (must use `isGuestActor`)
    assert.equal(/\bisGuest\b/.test(openFnSrc), false, 'openSettingsModal must not reference bare isGuest');
    assert.equal(/\bisGuest\b/.test(renderFnSrc), false, 'renderSettingsModal must not reference bare isGuest');

    // Real leader hydration method names (no broken nonexistent fetchFeatureAccess / fetchMirror)
    assert.equal(/this\.fetchFeatureAccess\s*\(/.test(openFnSrc), false, 'openSettingsModal must not call nonexistent this.fetchFeatureAccess()');
    assert.equal(/this\.fetchMirror\s*\(/.test(openFnSrc), false, 'openSettingsModal must not call nonexistent this.fetchMirror()');
    assert.ok(openFnSrc.includes('this.fetchFeatureAccessConfig'), 'openSettingsModal must call real this.fetchFeatureAccessConfig');
    assert.ok(openFnSrc.includes('this.fetchMirrorData'), 'openSettingsModal must call real this.fetchMirrorData');
    assert.ok(openFnSrc.includes('this.fetchCampaignData'), 'openSettingsModal must call real this.fetchCampaignData');

    // Markup built into local `html` and assigned to `this.sheetEl.innerHTML` BEFORE `this.sheetEl.hidden = false`
    const innerHtmlAssignIdx = renderFnSrc.indexOf('this.sheetEl.innerHTML = html;');
    const unhideIdx = renderFnSrc.indexOf('this.sheetEl.hidden = false;');
    assert.ok(innerHtmlAssignIdx > 0, 'renderSettingsModal must build local html and assign this.sheetEl.innerHTML = html');
    assert.ok(unhideIdx > innerHtmlAssignIdx, 'renderSettingsModal must set this.sheetEl.hidden = false AFTER assigning innerHTML');

    // Clean Copy check: zero unnecessary "3D" labels inside renderSettingsModal()
    assert.equal(/\b3D\b/.test(renderFnSrc), false, 'renderSettingsModal must avoid unnecessary "3D" labels');

    // 2B. CSS accordion rules & v189 guardrail
    assert.ok(ehCss.includes('details.eh-settings-accordion'), 'ember-haven-3d.css must style details.eh-settings-accordion');
    assert.ok(ehCss.includes('#ehSettingsModal .eh-mirror-card'), 'ember-haven-3d.css must protect #ehSettingsModal .eh-mirror-card flex-shrink');
    assert.ok(ehCss.includes('summary.eh-settings-accordion__head'), 'ember-haven-3d.css must style accordion summary header');
    assert.ok(ehCss.includes('.eh-settings-accordion__body'), 'ember-haven-3d.css must style accordion body');
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'ember-haven-3d.css must retain landscape 540px media query');
    assert.equal(
        ehCss.slice(landIdx).includes('margin-left: auto'),
        false,
        'v189 CSS guardrail: zero margin-left: auto allowed after @media (orientation: landscape) and (max-height: 540px)'
    );

    // 2C. Exact 3 top-level static ESM imports in koinonia-obby-core.js
    const obbyStaticImports = obbyJs.split(/\r?\n/).filter((line) => /^import\s/.test(line.trim()));
    assert.equal(obbyStaticImports.length, 3, `koinonia-obby-core.js must have exact 3 top-level static ESM imports, found ${obbyStaticImports.length}`);

    // 2D. Full v234 SW, HTML, JS & FAQ Parity (zero stale ?v=233)
    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v240';"), 'public/sw.js must use fog-portal-v240');
    assert.ok(sw.includes("const MEDIA_CACHE_NAME = 'fog-portal-media-v240';"), 'public/sw.js must use fog-portal-media-v240');
    assert.equal(sw.includes('?v=233'), false, 'public/sw.js must have zero stale ?v=233 refs');
    assert.equal(sw.includes('fog-portal-v233'), false, 'public/sw.js must have zero stale fog-portal-v233 refs');
    assert.equal(indexHtml.includes('?v=233'), false, 'public/index.html must have zero stale ?v=233 refs');
    assert.equal(playHtml.includes('?v=233'), false, 'public/play.html must have zero stale ?v=233 refs');
    assert.equal(playJoinHtml.includes('?v=233'), false, 'public/play-join.html must have zero stale ?v=233 refs');
    assert.equal(FAQ_ASSET_VERSION, '240', 'FAQ_ASSET_VERSION must be 234');
    assert.ok(faqJs.includes('?v=240'), 'public/faq/faq.js must reference ?v=240');
    assert.ok(faqHtml.includes('Synced · v240'), 'public/faq/index.html must display Synced · v240');
    assert.ok(faqHtml.includes('v240 / Current Portal Features'), 'public/faq/index.html must display v238 / Current Portal Features');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const file of fs.readdirSync(jsDir).filter((n) => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, file), 'utf8');
        assert.equal(src.includes('?v=233'), false, `public/js/${file} must have zero stale ?v=233 imports`);
    }

    // 2E. Exact 31 koinonia_* SQLite tables preserved (ZERO new tables)
    const db = new sqlite3.Database(':memory:');
    try {
        await runSql(db, 'CREATE TABLE youth (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, role TEXT)');
        await runSql(db, 'CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, date TEXT, venue TEXT)');
        await initEmberHavenSchema(db);
        await initKoinoniaSchema(db);
        const rows = await allSql(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC");
        assert.equal(rows.length, 31, `Exact 31 koinonia_* SQLite tables must be preserved, found ${rows.length}`);
    } finally {
        await closeDb(db);
    }
});
