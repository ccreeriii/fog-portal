'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const fsp = fs.promises;
const repositoryRoot = path.resolve(__dirname, '..');
const Dashboard = require(path.join(repositoryRoot, 'public', 'js', 'journey-dashboard.js'));

function createFakeDom({ withHomeShell = true } = {}) {
    const idRegistry = new Map();

    function matchesSimpleSelector(node, selector) {
        if (!node || node.nodeType !== 1) return false;
        const trimmed = selector.trim();
        if (!trimmed) return false;
        let rest = trimmed;
        const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
        if (tagMatch) {
            if (node.tagName !== tagMatch[0].toUpperCase()) return false;
            rest = rest.slice(tagMatch[0].length);
        }
        const idMatches = rest.match(/#[a-zA-Z0-9_-]+/g) || [];
        for (const idToken of idMatches) {
            if (node.id !== idToken.slice(1)) return false;
        }
        const classMatches = rest.match(/\.[a-zA-Z0-9_-]+/g) || [];
        for (const clsToken of classMatches) {
            if (!node.classList.contains(clsToken.slice(1))) return false;
        }
        return true;
    }

    function matchesSinglePath(node, pathExpr) {
        const parts = pathExpr.trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return false;
        if (!matchesSimpleSelector(node, parts[parts.length - 1])) return false;
        let current = node.parentNode;
        for (let i = parts.length - 2; i >= 0; i -= 1) {
            while (current && !matchesSimpleSelector(current, parts[i])) {
                current = current.parentNode;
            }
            if (!current) return false;
            current = current.parentNode;
        }
        return true;
    }

    function matchesSelectorList(node, selectorList) {
        return String(selectorList || '')
            .split(',')
            .some(part => matchesSinglePath(node, part));
    }

    function collectDescendants(root, out = []) {
        for (const child of root.childNodes) {
            if (child.nodeType === 1) {
                out.push(child);
                collectDescendants(child, out);
            }
        }
        return out;
    }

    class FakeTextNode {
        constructor(text) {
            this.nodeType = 3;
            this.textContent = String(text);
            this.parentNode = null;
        }
    }

    class FakeElement {
        constructor(tagName) {
            this.nodeType = 1;
            this.tagName = String(tagName || 'div').toUpperCase();
            this._id = '';
            this._className = '';
            this._textContent = '';
            this.dataset = {};
            this.style = {};
            this.attributes = new Map();
            this.childNodes = [];
            this.parentNode = null;
            this.listeners = new Map();
            this.disabled = false;
            this.type = '';
            this.src = '';
            this.alt = '';

            this.classList = {
                contains: cls => this._className.split(/\s+/).filter(Boolean).includes(cls),
                add: (...classes) => {
                    const next = new Set(this._className.split(/\s+/).filter(Boolean));
                    classes.forEach(c => c && next.add(c));
                    this._className = Array.from(next).join(' ');
                },
                remove: (...classes) => {
                    const drop = new Set(classes);
                    this._className = this._className
                        .split(/\s+/)
                        .filter(c => c && !drop.has(c))
                        .join(' ');
                },
                toggle: (cls, force) => {
                    const has = this.classList.contains(cls);
                    const shouldHave = force === undefined ? !has : Boolean(force);
                    if (shouldHave) this.classList.add(cls);
                    else this.classList.remove(cls);
                    return shouldHave;
                }
            };
        }

        get id() {
            return this._id;
        }

        set id(value) {
            const next = String(value || '');
            if (this._id && idRegistry.get(this._id) === this) {
                idRegistry.delete(this._id);
            }
            this._id = next;
            if (next) idRegistry.set(next, this);
        }

        get className() {
            return this._className;
        }

        set className(value) {
            this._className = String(value || '');
        }

        get firstChild() {
            return this.childNodes[0] || null;
        }

        get children() {
            return this.childNodes.filter(n => n.nodeType === 1);
        }

        get textContent() {
            if (this.childNodes.length === 0) return this._textContent;
            return this.childNodes.map(n => n.textContent || '').join('');
        }

        set textContent(value) {
            this.childNodes = [];
            this._textContent = value === null || value === undefined ? '' : String(value);
        }

        appendChild(node) {
            if (!node) return node;
            node.parentNode = this;
            this.childNodes.push(node);
            return node;
        }

        removeChild(node) {
            const idx = this.childNodes.indexOf(node);
            if (idx >= 0) {
                this.childNodes.splice(idx, 1);
                node.parentNode = null;
            }
            return node;
        }

        insertBefore(node, referenceNode) {
            const idx = this.childNodes.indexOf(referenceNode);
            node.parentNode = this;
            if (idx >= 0) this.childNodes.splice(idx, 0, node);
            else this.childNodes.push(node);
            return node;
        }

        setAttribute(name, value) {
            this.attributes.set(name, String(value));
            if (name === 'id') this.id = String(value);
            if (name === 'class') this.className = String(value);
        }

        getAttribute(name) {
            return this.attributes.has(name) ? this.attributes.get(name) : null;
        }

        addEventListener(type, fn) {
            if (!this.listeners.has(type)) this.listeners.set(type, []);
            this.listeners.get(type).push(fn);
        }

        closest(selector) {
            let cur = this;
            while (cur) {
                if (matchesSelectorList(cur, selector)) return cur;
                cur = cur.parentNode;
            }
            return null;
        }

        querySelectorAll(selector) {
            return collectDescendants(this).filter(node => matchesSelectorList(node, selector));
        }

        querySelector(selector) {
            return this.querySelectorAll(selector)[0] || null;
        }
    }

    const doc = {
        readyState: 'complete',
        body: new FakeElement('body'),
        createElement: tag => new FakeElement(tag),
        createTextNode: text => new FakeTextNode(text),
        getElementById: id => idRegistry.get(id) || null,
        addEventListener: () => {},
        querySelector: selector => doc.body.querySelector(selector),
        querySelectorAll: selector => doc.body.querySelectorAll(selector)
    };

    const pulseTab = doc.createElement('div');
    pulseTab.id = 'pulseDashboardTab';
    pulseTab.className = 'tab-content active';

    const dashboard = doc.createElement('main');
    dashboard.id = 'journeyFirstDashboard';
    dashboard.className = withHomeShell
        ? 'journey-home fog-premium fh-home-shell'
        : 'journey-home fog-premium';

    const greeting = doc.createElement('h2');
    greeting.id = 'journeyHomeGreeting';
    greeting.textContent = 'Good day';

    const portraitFrame = doc.createElement('div');
    portraitFrame.id = 'journeyHomePortraitFrame';
    const portrait = doc.createElement('img');
    portrait.id = 'journeyHomePortrait';
    portraitFrame.appendChild(portrait);

    const prayerCard = doc.createElement('section');
    prayerCard.id = 'journeyPrayerCard';
    const prayerLoading = doc.createElement('div');
    prayerLoading.className = 'journey-loading';
    prayerLoading.textContent = 'Preparing today’s Prayer Covenant…';
    prayerCard.appendChild(prayerLoading);

    const growthCard = doc.createElement('section');
    growthCard.id = 'journeyGrowthCard';
    const growthLoading = doc.createElement('div');
    growthLoading.className = 'journey-loading';
    growthLoading.textContent = 'Loading your Growth Journey…';
    growthCard.appendChild(growthLoading);

    const allEventsLink = doc.createElement('button');
    allEventsLink.id = 'fogHomeAllEventsLink';
    allEventsLink.textContent = 'See all events →';

    const eventsCard = doc.createElement('section');
    eventsCard.id = 'journeyEventsCard';
    eventsCard.className = 'journey-card journey-events fh-upnext-card';
    const eventsLoading = doc.createElement('div');
    eventsLoading.className = 'journey-loading';
    eventsLoading.textContent = 'Looking for what’s coming up…';
    eventsCard.appendChild(eventsLoading);

    const connectedCard = doc.createElement('section');
    connectedCard.id = 'journeyConnectedCard';

    dashboard.appendChild(greeting);
    dashboard.appendChild(portraitFrame);
    dashboard.appendChild(prayerCard);
    dashboard.appendChild(growthCard);
    dashboard.appendChild(allEventsLink);
    dashboard.appendChild(eventsCard);
    dashboard.appendChild(connectedCard);
    pulseTab.appendChild(dashboard);
    doc.body.appendChild(pulseTab);

    return {
        doc,
        dashboard,
        prayerCard,
        growthCard,
        eventsCard,
        connectedCard,
        allEventsLink
    };
}

function makeDashboardPayload(upcomingEvents) {
    return {
        success: true,
        onboarding: {
            templateCode: 'prayer-covenant-21',
            durationDays: 21,
            enrollment: { status: 'active', completedDays: 5 }
        },
        prayerRhythm: {
            available: true,
            completedToday: false,
            qualifyingDays: 5,
            targetDays: 7,
            windowDays: 14,
            consistencyPercent: 71.4
        },
        journey: {
            currentPhase: {
                phaseKey: 'belong',
                title: 'Belong',
                progressPercent: 50,
                essentialCompleted: 1,
                essentialTotal: 2,
                status: 'in_progress'
            },
            nextPhase: { phaseKey: 'commit', title: 'Commit' },
            nextInvitation: {
                kind: 'essential',
                phaseKey: 'belong',
                taskKey: 'belong-community-night',
                title: 'Join Community Night',
                description: 'Gather with your spiritual family.'
            },
            phases: Dashboard.PHASES.map((phase, idx) => ({
                phaseKey: phase.key,
                title: phase.title,
                status: idx === 0 ? 'completed' : idx === 1 ? 'in_progress' : 'not_started',
                sequenceState: idx === 0 ? 'completed' : idx === 1 ? 'current' : 'upcoming'
            }))
        },
        upcomingEvents
    };
}

function makeDeferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

test('v142 (1): Zero DOM wipe on identical #journeyEventsCard refresh; updates cleanly when payload changes', () => {
    const { doc, eventsCard } = createFakeDom({ withHomeShell: true });
    const win = { hubNavTo: () => {}, switchTab: () => {} };

    const eventsA = [
        {
            id: 101,
            name: 'Friday Worship Night',
            event_date: '2099-12-20',
            time_start: '19:00',
            venue: 'FOG Center'
        },
        {
            id: 102,
            name: 'Sunday Fellowship',
            event_date: '2099-12-27',
            time_start: '15:00',
            venue: 'Main Hall'
        }
    ];

    Dashboard.renderEvents(doc, win, { upcomingEvents: eventsA });

    const listBefore = eventsCard.querySelector('.journey-events__list');
    const firstBtnBefore = eventsCard.querySelectorAll('.journey-event')[0];
    const sigBefore = eventsCard.dataset.eventsSignature;
    assert.ok(listBefore, 'Initial render must create .journey-events__list');
    assert.ok(firstBtnBefore, 'Initial render must create first .journey-event button');
    assert.ok(sigBefore && sigBefore !== 'empty', 'Initial render must store eventsSignature');

    let removeCount = 0;
    const origRemoveChild = eventsCard.removeChild.bind(eventsCard);
    eventsCard.removeChild = node => {
        removeCount += 1;
        return origRemoveChild(node);
    };

    // Identical payload (freshly cloned objects) -> MUST skip rebuild with zero DOM removals
    const eventsAClone = eventsA.map(e => ({ ...e }));
    Dashboard.renderEvents(doc, win, { upcomingEvents: eventsAClone });

    assert.equal(removeCount, 0, 'Identical refresh must NOT call clear(card) / removeChild');
    assert.strictEqual(
        eventsCard.querySelector('.journey-events__list'),
        listBefore,
        'Identical refresh must preserve the exact .journey-events__list DOM node'
    );
    assert.strictEqual(
        eventsCard.querySelectorAll('.journey-event')[0],
        firstBtnBefore,
        'Identical refresh must preserve the exact .journey-event DOM element identity'
    );
    assert.equal(eventsCard.dataset.eventsSignature, sigBefore);

    // Changed event payload -> MUST re-render cleanly with updated signature
    const eventsB = [
        {
            id: 101,
            name: 'Friday Worship & Prayer Night',
            event_date: '2099-12-20',
            time_start: '19:30',
            venue: 'FOG Center'
        }
    ];
    Dashboard.renderEvents(doc, win, { upcomingEvents: eventsB });

    assert.ok(removeCount > 0, 'Changed payload must rebuild #journeyEventsCard');
    assert.notEqual(eventsCard.dataset.eventsSignature, sigBefore);
    assert.equal(
        eventsCard.querySelector('.journey-event__name').textContent,
        'Friday Worship & Prayer Night'
    );

    // Empty payload twice -> first renders .journey-empty, second skips rebuild
    Dashboard.renderEvents(doc, win, { upcomingEvents: [] });
    const emptyEl = eventsCard.querySelector('.journey-empty');
    assert.ok(emptyEl, 'Empty events list must render .journey-empty');
    assert.equal(eventsCard.dataset.eventsSignature, 'empty');

    removeCount = 0;
    Dashboard.renderEvents(doc, win, { upcomingEvents: [] });
    assert.equal(removeCount, 0, 'Repeated empty refresh must NOT clear .journey-empty');
    assert.strictEqual(eventsCard.querySelector('.journey-empty'), emptyEl);
});

test('v142 (2): Stale-while-revalidate preserves rendered cards during in-flight refresh, deduplicates bursts, and recovers after errors', async () => {
    const { doc, eventsCard } = createFakeDom({ withHomeShell: true });
    const eventsA = [
        {
            id: 201,
            name: 'Youth Encounter Night',
            event_date: '2099-11-15',
            time_start: '18:30',
            venue: 'Sanctuary'
        }
    ];

    let fetchMode = 'immediate';
    let deferredJourney = null;
    let journeyFetchCount = 0;

    const win = {
        currentMember: { id: 77, name: 'Maria Santos' },
        authReady: Promise.resolve(),
        navigator: { onLine: true },
        document: doc,
        addEventListener: () => {},
        setTimeout: fn => {
            fn();
            return 1;
        },
        clearTimeout: () => {},
        scrollTo: () => {},
        fetch: url => {
            if (String(url).startsWith('/api/growth-journey/me')) {
                journeyFetchCount += 1;
                if (fetchMode === 'deferred') {
                    return deferredJourney.promise;
                }
                if (fetchMode === 'fail') {
                    return Promise.resolve({ ok: false, status: 500, json: async () => ({}) });
                }
                return Promise.resolve({
                    ok: true,
                    status: 200,
                    json: async () => makeDashboardPayload(eventsA)
                });
            }
            return Promise.resolve({
                ok: true,
                status: 200,
                json: async () => ({
                    available: true,
                    prayedToday: false,
                    prayerPal: { youthId: 88, name: 'John Reyes' }
                })
            });
        }
    };

    Dashboard.install(win, doc);
    // Allow initial begin() Promise microtask chain to finish
    await new Promise(resolve => setImmediate(resolve));
    await new Promise(resolve => setImmediate(resolve));

    const firstEventNode = eventsCard.querySelectorAll('.journey-event')[0];
    assert.ok(firstEventNode, 'Cold boot must render initial upcoming event');
    assert.equal(eventsCard.querySelector('.journey-loading'), null);
    assert.equal(journeyFetchCount, 1);

    // Burst calls within 1500ms MUST skip redundant immediate fetches
    await win.renderHomeJourney();
    await win.loadSecretPrayerPal();
    assert.equal(
        journeyFetchCount,
        1,
        'Burst renderHomeJourney() / loadSecretPrayerPal() calls within 1500ms must not refetch'
    );

    // Stale-while-revalidate: start a forced refresh while fetch is pending
    fetchMode = 'deferred';
    deferredJourney = makeDeferred();
    const inFlight1 = win.renderJourneyDashboard({ force: true });
    const inFlight2 = win.renderJourneyDashboard({ force: true });
    assert.strictEqual(inFlight1, inFlight2, 'Concurrent renderDashboard calls must reuse active loadPromise');
    assert.equal(journeyFetchCount, 2, 'Concurrent calls must trigger only one fetch');

    // While fetch is STILL pending, existing rendered card MUST stay intact (never replaced by .journey-loading)
    assert.equal(
        eventsCard.querySelector('.journey-loading'),
        null,
        'Already-rendered #journeyEventsCard must NOT collapse back to .journey-loading during refresh'
    );
    assert.strictEqual(
        eventsCard.querySelectorAll('.journey-event')[0],
        firstEventNode,
        'Existing .journey-event DOM node must remain rendered while refresh is in-flight'
    );

    // Resolve deferred fetch with identical payload -> DOM node identity still preserved!
    deferredJourney.resolve({
        ok: true,
        status: 200,
        json: async () => makeDashboardPayload(eventsA)
    });
    await inFlight1;

    assert.strictEqual(
        eventsCard.querySelectorAll('.journey-event')[0],
        firstEventNode,
        'Resolving refresh with identical events must preserve .journey-event DOM identity'
    );

    // Error state must clear eventsSignature so subsequent recovery re-renders cleanly
    fetchMode = 'fail';
    await win.renderJourneyDashboard({ force: true });
    assert.ok(eventsCard.querySelector('.journey-error'), 'Failed refresh must render .journey-error');
    assert.equal(
        eventsCard.dataset.eventsSignature,
        undefined,
        'renderError must delete card.dataset.eventsSignature for clean recovery'
    );

    fetchMode = 'immediate';
    await win.renderJourneyDashboard({ force: true });
    assert.ok(eventsCard.querySelector('.journey-events__list'), 'Recovery after error must restore events list');
    assert.ok(eventsCard.dataset.eventsSignature, 'Recovery after error must restore eventsSignature');
});

test('v142 (3): Zero 60ms arrow width jump, idempotent fog-home.js sync, and stable min-height CSS', async () => {
    const events = [
        {
            id: 301,
            name: 'Worship & Word',
            event_date: '2099-10-10',
            time_start: '18:00',
            venue: 'FOG Center'
        },
        {
            id: 302,
            name: 'Discipleship Meetup',
            event_date: '2099-10-17',
            time_start: '16:00',
            venue: 'Room B'
        }
    ];

    // Inside .fh-home-shell: top 3 visible rows render 'Details →' immediately on frame 1
    const homeDom = createFakeDom({ withHomeShell: true });
    Dashboard.renderEvents(homeDom.doc, {}, { upcomingEvents: events });
    const homeArrows = homeDom.eventsCard.querySelectorAll('.journey-event__arrow');
    assert.equal(homeArrows.length, 2);
    assert.equal(
        homeArrows[0].textContent,
        'Details →',
        'Primary Up Next event inside .fh-home-shell must render "Details →" on initial paint'
    );
    assert.equal(
        homeArrows[1].textContent,
        'Details →',
        'Top 3 visible Up Next rows inside .fh-home-shell must render "Details →" on initial paint'
    );

    // Outside .fh-home-shell fallback: keeps '›'
    const fallbackDom = createFakeDom({ withHomeShell: false });
    Dashboard.renderEvents(fallbackDom.doc, {}, { upcomingEvents: events });
    const fallbackArrows = fallbackDom.eventsCard.querySelectorAll('.journey-event__arrow');
    assert.equal(fallbackArrows[0].textContent, '›', 'Non-home-shell fallback must keep "›"');

    // Verify fog-home.js syncUpNextEventsCard does ZERO redundant textContent writes
    const fogHomeSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');
    homeDom.allEventsLink.textContent = 'See all upcoming events (2) →';

    let linkWrites = 0;
    let arrowWrites = 0;
    const origAllLinkDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(homeDom.allEventsLink), 'textContent');
    Object.defineProperty(homeDom.allEventsLink, 'textContent', {
        get() { return origAllLinkDesc.get.call(this); },
        set(v) {
            linkWrites += 1;
            origAllLinkDesc.set.call(this, v);
        }
    });
    const firstArrow = homeArrows[0];
    Object.defineProperty(firstArrow, 'textContent', {
        get() { return origAllLinkDesc.get.call(this); },
        set(v) {
            arrowWrites += 1;
            origAllLinkDesc.set.call(this, v);
        }
    });

    const sandboxWin = {
        document: homeDom.doc,
        addEventListener: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        authReady: Promise.resolve()
    };
    sandboxWin.window = sandboxWin;
    vm.runInNewContext(fogHomeSource, sandboxWin);
    assert.equal(typeof sandboxWin.FogHome.syncUpNextEventsCard, 'function');

    // Reset write counters after init and verify an idempotent call writes nothing
    linkWrites = 0;
    arrowWrites = 0;
    sandboxWin.FogHome.syncUpNextEventsCard();
    assert.equal(linkWrites, 0, 'syncUpNextEventsCard must NOT rewrite unchanged allLink.textContent');
    assert.equal(arrowWrites, 0, 'syncUpNextEventsCard must NOT mutate firstArrow when it already reads "Details →"');

    // Verify fog-home.css enforces stable min-height + flex vertical centering on #journeyEventsCard.fh-upnext-card
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const upNextRuleMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+#journeyEventsCard\.fh-upnext-card\s*\{([\s\S]*?)\}/
    );
    assert.ok(upNextRuleMatch, 'fog-home.css must define #journeyEventsCard.fh-upnext-card rule');
    const ruleBody = upNextRuleMatch[1];
    assert.match(ruleBody, /min-height:\s*82px/i, 'Up Next card must enforce min-height: 82px');
    assert.match(ruleBody, /display:\s*flex/i, 'Up Next card must use flex layout for vertical centering');
    assert.match(ruleBody, /justify-content:\s*center/i, 'Up Next card must vertically center content');
});

test('v142 (4): Legacy app.js intervals (dynamicJourneyContainer & ogIntervalV19) self-clear when Journey-First Home is active', async () => {
    const appJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'app.js'), 'utf8');

    const dynamicMatch = appJs.match(/const legacyDynamicJourneyInterval = setInterval\([\s\S]*?\}, 2000\);/);
    assert.ok(dynamicMatch, 'app.js must assign legacy dynamicJourneyContainer interval to a clearable handle');
    const dynamicBlock = dynamicMatch[0];
    assert.match(dynamicBlock, /window\.__journeyFirstDashboardInstalled/);
    assert.match(dynamicBlock, /getElementById\('journeyFirstDashboard'\)/);
    assert.match(dynamicBlock, /clearInterval\(legacyDynamicJourneyInterval\)/);

    const ogMatch = appJs.match(/const ogIntervalV19 = setInterval\([\s\S]*?\}, 1500\);/);
    assert.ok(ogMatch, 'app.js must define guarded ogIntervalV19');
    const ogBlock = ogMatch[0];
    assert.match(ogBlock, /window\.__journeyFirstDashboardInstalled/);
    assert.match(ogBlock, /getElementById\('journeyFirstDashboard'\)/);
    assert.match(ogBlock, /clearInterval\(ogIntervalV19\)/);

    // Behavioral execution of both legacy interval blocks when #journeyFirstDashboard is active
    let renderHomeCalls = 0;
    let renderGrowthPathwayCalls = 0;
    const registered = [];
    const clearedIds = [];

    const ctx = {
        window: {
            __journeyFirstDashboardInstalled: true,
            renderHomeJourney: () => { renderHomeCalls += 1; },
            renderGrowthPathwayCard: () => { renderGrowthPathwayCalls += 1; }
        },
        document: {
            getElementById: id => {
                if (id === 'journeyFirstDashboard') return { id };
                if (id === 'dynamicJourneyContainer') return { id, innerHTML: '' };
                if (id === 'growTab') return { id };
                return null;
            }
        },
        setInterval: fn => {
            const id = registered.length + 1;
            registered.push({ id, fn });
            return id;
        },
        clearInterval: id => {
            clearedIds.push(id);
        }
    };

    vm.runInNewContext(`${dynamicBlock}\n${ogBlock}`, ctx);
    assert.equal(registered.length, 2);

    // Tick both intervals once
    registered.forEach(item => item.fn());

    assert.equal(renderHomeCalls, 0, 'dynamicJourneyContainer interval must NOT call window.renderHomeJourney() when Journey-First Home is active');
    assert.equal(renderGrowthPathwayCalls, 0, 'ogIntervalV19 must NOT call window.renderGrowthPathwayCard() when Journey-First Home is active');
    assert.deepEqual(clearedIds.sort(), [1, 2], 'Both legacy intervals must clearInterval() cleanly once Journey-First Home is detected');
});

test('v142 (5): fog-portal-v174 Cache-Busting Contract across public/sw.js and public/index.html', async () => {
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const homeJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');
    const journeyJs = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'journey-dashboard.js'), 'utf8');

    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v174'"), 'sw.js must bump CACHE_NAME to fog-portal-v174');
    assert.ok(sw.includes('/js/app.js?v=13.42'), 'sw.js must precache /js/app.js?v=13.42');
    assert.ok(sw.includes('/js/fog-home.js?v=158'), 'sw.js must precache /js/fog-home.js?v=158');
    assert.ok(sw.includes('/css/fog-home.css?v=156'), 'sw.js must precache /css/fog-home.css?v=156');
    assert.ok(sw.includes('/js/journey-dashboard.js?v=158'), 'sw.js must precache /js/journey-dashboard.js?v=158');

    assert.ok(html.includes('fog_sw_reloaded_v174'), 'index.html must bump reload guard to fog_sw_reloaded_v174');
    assert.ok(html.includes('/js/app.js?v=13.42'), 'index.html must load /js/app.js?v=13.42');
    assert.ok(html.includes('/js/fog-home.js?v=158'), 'index.html must load /js/fog-home.js?v=158');
    assert.ok(html.includes('/css/fog-home.css?v=156'), 'index.html must link /css/fog-home.css?v=156');
    assert.ok(html.includes('/js/journey-dashboard.js?v=158'), 'index.html must load /js/journey-dashboard.js?v=158');

    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(homeJs), false, 'fog-home.js must keep zero inline handlers');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(journeyJs), false, 'journey-dashboard.js must keep zero inline handlers');
});
