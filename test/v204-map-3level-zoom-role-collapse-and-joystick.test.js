'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
test('v204 - 3-Level Archipelago Map Zoom, Unclipped Region Strip, Working Role Drawer Collapse & Main-Map Joystick Parity', async (t) => {
    const eh = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
    const db = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
    await t.test('1. Role drawer [hidden] strictly hides drawer & _refreshHudDom syncs hidden state', () => {
        assert.ok(css.includes('.kdb-role-drawer[hidden]') && css.includes('display: none !important;'));
        assert.ok(db.includes('rDraw.hidden = !this.roleDrawerOpen;'));
    });
    await t.test('2. 3-level map zoom (Full -> Region -> Day Focus -> Play), unclipped strip & nav bar outside SVG', () => {
        assert.ok(eh.includes('data-eh-db-zoom-level="1"'));
        assert.ok(eh.includes('data-eh-db-zoom-level="2"'));
        assert.ok(eh.includes('data-eh-db-zoom-level="3"'));
        assert.ok(eh.includes('TAP TO PLAY DAY'));
        assert.ok(!eh.includes('fill="${pillFill}" stroke="#FEF08A" stroke-width="1" pointer-events="none"'), 'TAP TO PLAY pill must be clickable');
        const mL3 = eh.match(/if \(wasZoomed && dayObj && dayObj\.unlocked\) \{[\s\S]*?this\.([A-Za-z0-9_$]+)\(dayNum\)/);
        assert.ok(mL3 && mL3[1], 'Level-3 tap must call a launcher method');
        const realMethodDefRe = new RegExp('(?:^|\\n)[ \\t]*(?:async\\s+)?' + mL3[1] + '\\s*\\(');
        assert.ok(realMethodDefRe.test(eh), 'Level-3 launcher method ' + mL3[1] + ' must exist on EmberHavenEngine');
        assert.ok(eh.includes('this.dawnbreakState.focusedDay = dayNum;'));
        assert.ok(css.includes('.eh-db-reg-strip') && css.includes('min-height: 40px;'));
        assert.ok(css.includes('.eh-db-map-nav-bar'));
    });
    await t.test('3. Joystick matches Main Map (126px/112px + 50px orange-cream knob) & fog-portal-v250 parity', () => {
        assert.ok(css.includes('flex: 0 0 126px;') && css.includes('flex: 0 0 112px;'));
        assert.ok(css.includes('flex: 0 0 50px;') && css.includes('#EA580C 100%'));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v250'"));
    });
});
