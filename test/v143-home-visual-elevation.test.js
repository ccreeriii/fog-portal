const test = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const path = require('node:path');
const vm = require('node:vm');

const repositoryRoot = path.resolve(__dirname, '..');
const Dashboard = require(path.join(repositoryRoot, 'public', 'js', 'journey-dashboard.js'));

class FakeClassList {
    constructor(node) {
        this._node = node;
    }

    _tokens() {
        return String(this._node.className || '').trim().split(/\s+/).filter(Boolean);
    }

    contains(cls) {
        return this._tokens().includes(cls);
    }

    add(...classes) {
        const set = new Set(this._tokens());
        classes.forEach(c => { if (c) set.add(c); });
        this._node.className = Array.from(set).join(' ');
    }

    remove(...classes) {
        const removeSet = new Set(classes);
        this._node.className = this._tokens().filter(c => !removeSet.has(c)).join(' ');
    }

    toggle(cls, force) {
        const has = this.contains(cls);
        const shouldHave = force === undefined ? !has : Boolean(force);
        if (shouldHave) this.add(cls);
        else this.remove(cls);
        return shouldHave;
    }
}

class FakeElement {
    constructor(tagName) {
        this.tagName = String(tagName || 'div').toUpperCase();
        this.id = '';
        this.className = '';
        this.type = '';
        this.children = [];
        this.parentNode = null;
        this.dataset = {};
        this.attributes = {};
        this.style = {};
        this.hidden = false;
        this._text = '';
        this._listeners = {};
        this.classList = new FakeClassList(this);
    }

    get firstChild() {
        return this.children[0] || null;
    }

    get textContent() {
        if (this.children.length === 0) return this._text;
        return this._text + this.children.map(c => c.textContent).join('');
    }

    set textContent(value) {
        this._text = value === undefined || value === null ? '' : String(value);
        this.children = [];
    }

    appendChild(child) {
        if (!child) return child;
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        this.children.push(child);
        return child;
    }

    removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) {
            this.children.splice(idx, 1);
            child.parentNode = null;
        }
        return child;
    }

    setAttribute(name, value) {
        this.attributes[name] = String(value);
        if (name === 'id') this.id = String(value);
        if (name === 'class') this.className = String(value);
    }

    getAttribute(name) {
        if (name === 'id') return this.id || null;
        if (name === 'class') return this.className || null;
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
    }

    hasAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attributes, name);
    }

    addEventListener(type, fn) {
        if (!this._listeners[type]) this._listeners[type] = [];
        this._listeners[type].push(fn);
    }

    matches(selector) {
        const trimmed = String(selector || '').trim();
        if (!trimmed) return false;
        if (trimmed.includes(',')) {
            return trimmed.split(',').some(part => this.matches(part));
        }
        if (trimmed.includes(' ')) {
            const parts = trimmed.split(/\s+/).filter(Boolean);
            if (!this.matches(parts[parts.length - 1])) return false;
            let cursor = this.parentNode;
            let partIdx = parts.length - 2;
            while (cursor && partIdx >= 0) {
                if (cursor.matches(parts[partIdx])) partIdx -= 1;
                cursor = cursor.parentNode;
            }
            return partIdx < 0;
        }
        const attrMatch = trimmed.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (attrMatch) {
            const attrName = attrMatch[1];
            const expectedVal = attrMatch[2];
            if (!this.hasAttribute(attrName)) return false;
            return expectedVal === undefined ? true : this.getAttribute(attrName) === expectedVal;
        }
        const idMatch = trimmed.match(/#([A-Za-z0-9_-]+)/);
        if (idMatch && this.id !== idMatch[1]) return false;
        const classMatches = [...trimmed.matchAll(/\.([A-Za-z0-9_-]+)/g)].map(m => m[1]);
        for (const cls of classMatches) {
            if (!this.classList.contains(cls)) return false;
        }
        const tagMatch = trimmed.match(/^([a-zA-Z0-9]+)/);
        if (tagMatch && this.tagName !== tagMatch[1].toUpperCase()) return false;
        return Boolean(idMatch || classMatches.length || tagMatch);
    }

    closest(selector) {
        let cursor = this;
        while (cursor) {
            if (cursor.matches(selector)) return cursor;
            cursor = cursor.parentNode;
        }
        return null;
    }

    querySelectorAll(selector) {
        const results = [];
        const walk = node => {
            for (const child of node.children) {
                if (child.matches(selector)) results.push(child);
                walk(child);
            }
        };
        walk(this);
        return results;
    }

    querySelector(selector) {
        return this.querySelectorAll(selector)[0] || null;
    }
}

function createHomeDom({ withHomeShell = true } = {}) {
    const body = new FakeElement('body');
    const homeTab = new FakeElement('div');
    homeTab.id = 'pulseDashboardTab';
    homeTab.className = 'tab-content active fog-home-tab';

    const dashboard = new FakeElement('main');
    dashboard.id = 'journeyFirstDashboard';
    dashboard.className = withHomeShell ? 'journey-home fog-premium fh-home-shell' : 'journey-home';

    const portraitFrame = new FakeElement('button');
    portraitFrame.id = 'journeyHomePortraitFrame';
    portraitFrame.type = 'button';
    portraitFrame.className = 'journey-home__portrait fh-greeting-avatar';
    portraitFrame.setAttribute('data-home-nav', 'profile');

    const portraitImg = new FakeElement('img');
    portraitImg.id = 'journeyHomePortrait';
    portraitFrame.appendChild(portraitImg);

    const checkinQrBtn = new FakeElement('button');
    checkinQrBtn.id = 'fogHomeCheckinQrBtn';
    checkinQrBtn.type = 'button';
    checkinQrBtn.className = 'fh-pill fh-pill--qr';
    checkinQrBtn.setAttribute('data-home-action', 'open-checkin-qr');

    const eventsCard = new FakeElement('section');
    eventsCard.id = 'journeyEventsCard';
    eventsCard.className = 'journey-card journey-events fh-upnext-card';

    const allEventsLink = new FakeElement('button');
    allEventsLink.id = 'fogHomeAllEventsLink';
    allEventsLink.textContent = 'See all events →';

    const qrModal = new FakeElement('div');
    qrModal.id = 'myCheckinQrModal';

    dashboard.appendChild(portraitFrame);
    dashboard.appendChild(checkinQrBtn);
    dashboard.appendChild(allEventsLink);
    dashboard.appendChild(eventsCard);
    homeTab.appendChild(dashboard);
    body.appendChild(homeTab);
    body.appendChild(qrModal);

    const byId = {
        pulseDashboardTab: homeTab,
        journeyFirstDashboard: dashboard,
        journeyHomePortraitFrame: portraitFrame,
        journeyHomePortrait: portraitImg,
        fogHomeCheckinQrBtn: checkinQrBtn,
        journeyEventsCard: eventsCard,
        fogHomeAllEventsLink: allEventsLink,
        myCheckinQrModal: qrModal
    };

    const docListeners = {};
    const doc = {
        body,
        readyState: 'complete',
        createElement: tag => new FakeElement(tag),
        getElementById: id => byId[id] || null,
        querySelector: sel => body.querySelector(sel),
        querySelectorAll: sel => body.querySelectorAll(sel),
        addEventListener: (type, fn) => {
            if (!docListeners[type]) docListeners[type] = [];
            docListeners[type].push(fn);
        },
        dispatchClick: target => {
            const evt = { target, preventDefault() {} };
            (docListeners.click || []).forEach(fn => fn(evt));
        }
    };

    return {
        doc,
        body,
        homeTab,
        dashboard,
        portraitFrame,
        portraitImg,
        checkinQrBtn,
        eventsCard,
        allEventsLink,
        qrModal
    };
}

test('v143 (1): Top-right header avatar is hidden strictly on Home without hiding notification bell', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const fogHomeSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');

    // Top header bar contains both notification bell (with unread badge) and #headerProfileAvatar
    const headerStart = html.indexOf('<header id="mainHeader"');
    const headerEnd = html.indexOf('</header>', headerStart);
    assert.ok(headerStart >= 0 && headerEnd > headerStart, '#mainHeader must exist in public/index.html');
    const headerSlice = html.slice(headerStart, headerEnd);
    assert.ok(headerSlice.includes('id="headerNotificationBell"'), 'Header must contain #headerNotificationBell');
    assert.ok(headerSlice.includes('id="headerNotificationBadge"'), 'Header must contain #headerNotificationBadge');
    assert.ok(headerSlice.includes('id="headerProfileAvatar"'), 'Header must contain #headerProfileAvatar');

    // fog-home.css hides ONLY #headerProfileAvatar strictly under body.fog-home-active
    assert.match(
        homeCss,
        /body\.fog-home-active\s+#headerProfileAvatar[\s\S]*?display:\s*none\s*!important/i,
        'fog-home.css must hide #headerProfileAvatar under body.fog-home-active'
    );
    assert.equal(
        /body\.fog-home-active[^{]*#headerNotificationBell/i.test(homeCss),
        false,
        'fog-home.css must NOT hide #headerNotificationBell on Home'
    );
    assert.equal(
        /body\.fog-home-active[^{]*#headerNotificationBadge/i.test(homeCss),
        false,
        'fog-home.css must NOT hide #headerNotificationBadge on Home'
    );

    // Behavioral verification: fog-home.js toggles body.fog-home-active on Home vs. other tabs
    const dom = createHomeDom();
    const sandboxWin = {
        document: dom.doc,
        addEventListener: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        authReady: Promise.resolve()
    };
    sandboxWin.window = sandboxWin;
    vm.runInNewContext(fogHomeSource, sandboxWin);

    assert.equal(
        dom.body.classList.contains('fog-home-active'),
        true,
        'body.fog-home-active must be active when #pulseDashboardTab is visible'
    );

    // Switch away to Profile/Events/other tab -> body.fog-home-active must turn off so header avatar reappears
    dom.homeTab.classList.remove('active');
    sandboxWin.FogHome.syncHomeActiveState();
    assert.equal(
        dom.body.classList.contains('fog-home-active'),
        false,
        'body.fog-home-active must clear when switching off Home tab'
    );

    // Return to Home -> body.fog-home-active must turn back on
    dom.homeTab.classList.add('active');
    sandboxWin.FogHome.syncHomeActiveState();
    assert.equal(
        dom.body.classList.contains('fog-home-active'),
        true,
        'body.fog-home-active must reactivate when returning to Home tab'
    );
});

test('v143 (2): Warm #FAF8F5 canvas, Elevated Welcome Card, >=68px Home Avatar, warm-amber Check-In QR & delegated profile tap', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const fogHomeSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');

    // 1. Warm page canvas #FAF8F5 vs crisp white cards #FFFFFF with #EAE3DA borders
    assert.match(homeCss, /--fh-surface:\s*#FFFFFF/i, 'Card surface variable must stay pure crisp #FFFFFF');
    assert.match(homeCss, /--fh-canvas:\s*#FAF8F5/i, 'Home canvas variable must be #FAF8F5');
    assert.match(homeCss, /--fh-border:\s*#EAE3DA/i, 'Card border variable must be #EAE3DA');
    assert.match(
        homeCss,
        /#pulseDashboardTab\.fog-home-tab[\s\S]*?background:\s*#FAF8F5\s*!important/i,
        '#pulseDashboardTab.fog-home-tab must use warm #FAF8F5 canvas'
    );
    assert.match(
        homeCss,
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell[\s\S]*?background:\s*#FAF8F5\s*!important/i,
        '#journeyFirstDashboard.fh-home-shell must use warm #FAF8F5 canvas'
    );

    // 2. Elevated Welcome Identity Card styling
    const welcomeMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+\.journey-home__welcome\.fh-greeting-header\s*\{([\s\S]*?)\}/
    );
    assert.ok(welcomeMatch, 'fog-home.css must style Zone 1 .journey-home__welcome.fh-greeting-header');
    assert.match(welcomeMatch[1], /linear-gradient\(180deg,\s*#FFFBF5\s+0%,\s*#FFFFFF\s+100%\)/i);
    assert.match(welcomeMatch[1], /border:\s*1px\s+solid\s+#EFE4D6/i);
    assert.match(welcomeMatch[1], /border-radius:\s*20px/i);

    // 3. Enlarged circular Home avatar (>= 68px mobile, 74px desktop) + 3px white ring + #FDBA74 halo
    const avatarMatch = homeCss.match(
        /#pulseDashboardTab\s+#journeyFirstDashboard\.fh-home-shell\s+\.journey-home__portrait\.fh-greeting-avatar\s*\{([\s\S]*?)\}/
    );
    assert.ok(avatarMatch, 'fog-home.css must style .journey-home__portrait.fh-greeting-avatar');
    const avatarWidth = Number((avatarMatch[1].match(/width:\s*(\d+)px/i) || [])[1] || 0);
    const avatarHeight = Number((avatarMatch[1].match(/height:\s*(\d+)px/i) || [])[1] || 0);
    assert.ok(avatarWidth >= 68 && avatarHeight >= 68, `Home avatar must be >= 68px (got ${avatarWidth}x${avatarHeight})`);
    assert.match(avatarMatch[1], /border:\s*3px\s+solid\s+#FFFFFF/i, 'Home avatar must have crisp 3px solid #FFFFFF ring');
    assert.match(avatarMatch[1], /#FDBA74/i, 'Home avatar must have subtle warm amber #FDBA74 outer halo');
    assert.match(homeCss, /@media\s*\(min-width:\s*768px\)[\s\S]*?\.fh-greeting-avatar\s*\{[\s\S]*?width:\s*74px/i, 'Desktop Home avatar must scale to 74px');

    // 4. Soft warm-amber Check-In QR button (ZERO black/ink fill) + #F3ECE3 hairline
    const qrRuleMatch = homeCss.match(/\.fh-pill--qr\s*\{([\s\S]*?)\}/);
    assert.ok(qrRuleMatch, 'fog-home.css must define .fh-pill--qr');
    assert.match(qrRuleMatch[1], /background:\s*#FFF7ED/i, '.fh-pill--qr must use soft warm-amber #FFF7ED fill');
    assert.match(qrRuleMatch[1], /color:\s*#C2410C/i, '.fh-pill--qr must use bold #C2410C text');
    assert.match(qrRuleMatch[1], /border:\s*1px\s+solid\s+#FDBA74/i, '.fh-pill--qr must use #FDBA74 border');
    assert.equal(
        /background:\s*(var\(--fh-ink\)|#000|#111|#1C1917)/i.test(qrRuleMatch[1]),
        false,
        '.fh-pill--qr must NOT use harsh black or var(--fh-ink) fill'
    );
    assert.match(homeCss, /\.fh-pill--qr:hover[\s\S]*?background:\s*#FFEDD5/i, '.fh-pill--qr hover must shift to #FFEDD5');
    assert.match(homeCss, /border-top:\s*1px\s+solid\s+#F3ECE3/i, 'Welcome Card action row must use #F3ECE3 hairline');

    // 5. Markup & canonical IDs preservation in public/index.html
    const homeStart = html.indexOf('<div id="pulseDashboardTab"');
    const homeEnd = html.indexOf('<div id="profileTab"', homeStart);
    assert.ok(homeStart >= 0 && homeEnd > homeStart);
    const homeSlice = html.slice(homeStart, homeEnd);

    [
        'journeyFirstDashboard',
        'fogHomeHeroZone',
        'journeyHomePortraitFrame',
        'journeyHomePortrait',
        'fogHomeDateEyebrow',
        'journeyHomeGreeting',
        'fogHomePointsPill',
        'fogHomePointsValue',
        'fogHomeCheckinQrBtn',
        'journeyPrayerCard',
        'journeyGrowthCard',
        'journeyEventsCard',
        'journeyConnectedCard'
    ].forEach(id => {
        assert.ok(homeSlice.includes(`id="${id}"`), `Home markup must preserve #${id}`);
    });

    // Zero duplicate IDs & zero inline event handlers in #pulseDashboardTab
    const homeIds = [...homeSlice.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(homeIds).size, homeIds.length, '#pulseDashboardTab must have zero duplicate DOM IDs');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(homeSlice), false, 'Home markup must have zero inline handlers');
    assert.equal(/\bon(click|input|submit|change)\s*=/i.test(fogHomeSource), false, 'fog-home.js must have zero inline handlers');

    // Avatar is a semantic button wired via delegated data-home-nav="profile"
    assert.match(
        homeSlice,
        /<button[^>]*id="journeyHomePortraitFrame"[^>]*data-home-nav="profile"/i,
        '#journeyHomePortraitFrame must be a semantic <button> wired via delegated data-home-nav="profile"'
    );
    assert.ok(homeSlice.includes('My Check-In QR'), 'Check-In QR button must read "My Check-In QR"');

    // Points pill sits inside .fh-greeting-copy beneath #journeyHomeGreeting
    const greetingIdx = homeSlice.indexOf('id="journeyHomeGreeting"');
    const pointsIdx = homeSlice.indexOf('id="fogHomePointsPill"');
    const actionsIdx = homeSlice.indexOf('fh-welcome-actions');
    assert.ok(
        greetingIdx > 0 && pointsIdx > greetingIdx && actionsIdx > pointsIdx,
        '#fogHomePointsPill must sit right beneath #journeyHomeGreeting and above .fh-welcome-actions'
    );

    // 6. Behavioral check: tapping Home avatar (img inside button) jumps to profileTab; tapping QR opens modal
    const dom = createHomeDom();
    const switchedTabs = [];
    let qrOpened = 0;
    const sandboxWin = {
        document: dom.doc,
        switchTab: tabId => switchedTabs.push(tabId),
        FogProfileForms: { openMyCheckinQrModal: () => { qrOpened += 1; } },
        addEventListener: () => {},
        setTimeout: () => 1,
        clearTimeout: () => {},
        authReady: Promise.resolve()
    };
    sandboxWin.window = sandboxWin;
    vm.runInNewContext(fogHomeSource, sandboxWin);

    // Click inner <img> inside #journeyHomePortraitFrame -> bubbles to [data-home-nav="profile"]
    dom.doc.dispatchClick(dom.portraitImg);
    assert.deepEqual(switchedTabs, ['profileTab'], 'Tapping Home avatar must navigate smoothly to My Profile (profileTab)');

    // Click Check-In QR button -> opens #myCheckinQrModal via delegated data-home-action
    dom.doc.dispatchClick(dom.checkinQrBtn);
    assert.equal(qrOpened, 1, 'Tapping My Check-In QR button must trigger openMyCheckinQrModal()');
});

test('v143 (3): Top 3 Up Next events render with zero flicker, frame-1 "Details →" on all 3 rows, and preserved v142 signature stability', async () => {
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');
    const fogHomeSource = await fsp.readFile(path.join(repositoryRoot, 'public', 'js', 'fog-home.js'), 'utf8');

    // CSS hides 4th+ event (:nth-child(n + 4)), NOT 2nd+ (:nth-child(n + 2)), with hairline dividers
    assert.match(
        homeCss,
        /#journeyEventsCard\.fh-upnext-card:not\(\.fh-events-expanded\)\s+\.journey-events__list\s+\.journey-event:nth-child\(n\s*\+\s*4\)\s*\{\s*display:\s*none\s*!important;/i,
        'fog-home.css must hide :nth-child(n + 4) so top 3 events display inside Up Next card'
    );
    assert.equal(
        /#journeyEventsCard\.fh-upnext-card:not\(\.fh-events-expanded\)\s+\.journey-events__list\s+\.journey-event:nth-child\(n\s*\+\s*2\)\s*\{\s*display:\s*none/i.test(homeCss),
        false,
        'fog-home.css must NOT hide 2nd and 3rd upcoming events'
    );
    assert.match(homeCss, /\.journey-event\s*\+\s*\.journey-event\s*\{[\s\S]*?border-top:\s*1px\s+solid\s+#F1EAE1/i, 'Up Next rows must separate cleanly with #F1EAE1 hairline dividers');

    // selectUpcomingEvents slices cleanly to Top 3 when 5 upcoming events exist
    const fiveUpcoming = [
        { id: 105, name: 'Event 5', event_date: '2099-11-28', time_start: '18:00', venue: 'Hall E' },
        { id: 101, name: 'Youth Worship Night', event_date: '2099-11-01', time_start: '18:30', venue: 'FOG Center' },
        { id: 103, name: 'Campfire Fellowship', event_date: '2099-11-14', time_start: '16:00', venue: 'Main Hall' },
        { id: 102, name: 'Bible Study Circle', event_date: '2099-11-07', time_start: '17:00', venue: 'Room 2' },
        { id: 104, name: 'Event 4', event_date: '2099-11-21', time_start: '15:00', venue: 'Hall D' }
    ];
    const top3 = Dashboard.selectUpcomingEvents(fiveUpcoming, new Date('2099-10-01T00:00:00Z'));
    assert.equal(top3.length, 3, 'selectUpcomingEvents must return top 3 nearest upcoming events');
    assert.deepEqual(top3.map(e => e.id), [101, 102, 103], 'Top 3 events must be sorted chronologically');

    // Initial render inside .fh-home-shell paints 'Details →' on ALL 3 rows on frame 1
    const homeDom = createHomeDom({ withHomeShell: true });
    Dashboard.renderEvents(homeDom.doc, {}, { upcomingEvents: fiveUpcoming });
    const listBefore = homeDom.eventsCard.querySelector('.journey-events__list');
    const arrows = homeDom.eventsCard.querySelectorAll('.journey-event__arrow');
    assert.equal(arrows.length, 3, 'Up Next card must render 3 event rows');
    arrows.forEach((arrow, idx) => {
        assert.equal(arrow.textContent, 'Details →', `Row ${idx + 1} inside .fh-home-shell must paint "Details →" on frame 1`);
    });

    // v142 signature-diff preservation: identical refresh performs ZERO DOM wipe
    Dashboard.renderEvents(homeDom.doc, {}, { upcomingEvents: fiveUpcoming });
    assert.strictEqual(
        homeDom.eventsCard.querySelector('.journey-events__list'),
        listBefore,
        'Identical events refresh must preserve exact DOM list reference (zero flicker)'
    );

    // Non-home-shell fallback keeps '›'
    const fallbackDom = createHomeDom({ withHomeShell: false });
    Dashboard.renderEvents(fallbackDom.doc, {}, { upcomingEvents: fiveUpcoming });
    fallbackDom.eventsCard.querySelectorAll('.journey-event__arrow').forEach(arrow => {
        assert.equal(arrow.textContent, '›', 'Non-home-shell fallback must keep "›"');
    });

    // fog-home.js syncUpNextEventsCard does ZERO redundant textContent writes on all 3 rows when already "Details →"
    let arrowWrites = 0;
    const origDesc = Object.getOwnPropertyDescriptor(FakeElement.prototype, 'textContent');
    arrows.forEach(arrow => {
        Object.defineProperty(arrow, 'textContent', {
            get() { return origDesc.get.call(this); },
            set(v) {
                arrowWrites += 1;
                origDesc.set.call(this, v);
            }
        });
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

    arrowWrites = 0;
    sandboxWin.FogHome.syncUpNextEventsCard();
    assert.equal(arrowWrites, 0, 'syncUpNextEventsCard must perform ZERO redundant arrow writes across all 3 rows');
    assert.equal(
        homeDom.allEventsLink.textContent,
        'See all upcoming events (3) →',
        'See all upcoming events link must show count (3)'
    );

    // If legacy arrows read '›', syncUpNextEventsCard updates all 3 rows cleanly
    arrows.forEach(a => origDesc.set.call(a, '›'));
    arrowWrites = 0;
    sandboxWin.FogHome.syncUpNextEventsCard();
    assert.equal(arrowWrites, 3, 'syncUpNextEventsCard must upgrade all 3 legacy "›" arrows to "Details →"');
    arrows.forEach((a, idx) => {
        assert.equal(a.textContent, 'Details →', `Upgraded row ${idx + 1} must read "Details →"`);
    });
});

test('v143 (4): Compact horizontal 4-tile quick strip & fog-portal-v148 cache-busting alignment', async () => {
    const html = await fsp.readFile(path.join(repositoryRoot, 'public', 'index.html'), 'utf8');
    const sw = await fsp.readFile(path.join(repositoryRoot, 'public', 'sw.js'), 'utf8');
    const homeCss = await fsp.readFile(path.join(repositoryRoot, 'public', 'css', 'fog-home.css'), 'utf8');

    // Compact horizontal quick tiles
    const tileMatch = homeCss.match(/\.fh-quick-tile\s*\{([\s\S]*?)\}/);
    assert.ok(tileMatch, 'fog-home.css must define .fh-quick-tile');
    assert.match(tileMatch[1], /display:\s*flex/i, '.fh-quick-tile must use flex display');
    assert.match(tileMatch[1], /flex-direction:\s*row/i, '.fh-quick-tile must use horizontal flex-direction: row');
    assert.match(tileMatch[1], /align-items:\s*center/i, '.fh-quick-tile must align items horizontally centered');
    assert.match(tileMatch[1], /min-height:\s*58px/i, '.fh-quick-tile must enforce compact min-height: 58px');

    const iconMatch = homeCss.match(/\.fh-quick-tile-icon\s*\{([\s\S]*?)\}/);
    assert.ok(iconMatch, 'fog-home.css must define .fh-quick-tile-icon');
    assert.match(iconMatch[1], /width:\s*36px/i, '.fh-quick-tile-icon must be 36px wide');
    assert.match(iconMatch[1], /height:\s*36px/i, '.fh-quick-tile-icon must be 36px tall');

    // Responsive 2x2 mobile -> 4x1 desktop grid
    assert.match(homeCss, /\.fh-quick-strip[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/i);
    assert.match(homeCss, /@media\s*\(min-width:\s*768px\)[\s\S]*?\.fh-quick-strip[\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/i);

    // All 4 quick strip items present in markup
    assert.ok(html.includes('id="fogHomeQuickStrip" class="fh-quick-strip fh-quick-grid"'));
    assert.ok(html.includes('data-home-nav="prayer-wall"'));
    assert.ok(html.includes('data-home-nav="forms"'));
    assert.ok(html.includes('data-home-nav="arcade"'));
    assert.ok(html.includes('data-home-nav="faq"'));

    // fog-portal-v184 cache-busting across public/sw.js and public/index.html
    assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v184'"), 'sw.js must bump CACHE_NAME to fog-portal-v184');
    assert.ok(sw.includes('/css/fog-home.css?v=156'), 'sw.js must precache /css/fog-home.css?v=156');
    assert.ok(sw.includes('/js/fog-home.js?v=158'), 'sw.js must precache /js/fog-home.js?v=158');
    assert.ok(sw.includes('/js/journey-dashboard.js?v=158'), 'sw.js must precache /js/journey-dashboard.js?v=158');

    assert.ok(html.includes('fog_sw_reloaded_v184'), 'index.html must bump reload guard to fog_sw_reloaded_v184');
    assert.ok(html.includes('/css/fog-home.css?v=156'), 'index.html must link /css/fog-home.css?v=156');
    assert.ok(html.includes('/js/fog-home.js?v=158'), 'index.html must load /js/fog-home.js?v=158');
    assert.ok(html.includes('/js/journey-dashboard.js?v=158'), 'index.html must load /js/journey-dashboard.js?v=158');
});
