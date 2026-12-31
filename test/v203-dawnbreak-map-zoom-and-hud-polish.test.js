'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
test('v203 - Zoomable Topographic Archipelago Map, Perfect-Circle Joystick, Stacked Circular Controls & Top-Right Collapsible Role Pill', async (t) => {
    const eh = fs.readFileSync(path.join(root, 'public/js/ember-haven-3d.js'), 'utf8');
    const db = fs.readFileSync(path.join(root, 'public/js/koinonia-dawnbreak-3d.js'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'public/css/ember-haven-3d.css'), 'utf8');
    const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');
    await t.test('1. Zoomable 4:3 topographic Archipelago Map with 5 regions, zoom-in/out & 1-tap zoomed launch', () => {
        assert.ok(eh.includes('data-eh-dawnbreak-region="harbor_port"'));
        assert.ok(eh.includes('data-eh-dawnbreak-region="open_sea_voyage"'));
        assert.ok(eh.includes('data-eh-dawnbreak-region="mountain_ridge"'));
        assert.ok(eh.includes('data-eh-dawnbreak-region="coral_lagoon"'));
        assert.ok(eh.includes('data-eh-dawnbreak-region="spire_terraces"'));
        assert.ok(eh.includes('data-eh-dawnbreak-zoom-out="1"'));
        assert.ok(eh.includes('viewBox="${activeViewBox}"'));
        assert.ok(eh.includes('if (wasZoomed && dayObj && dayObj.unlocked)'));
        assert.ok(css.includes('aspect-ratio: 640 / 460'));
    });
    await t.test('2. Perfect-circle non-squishable joystick, stacked circular DASH over JUMP & compact Peace pill', () => {
        assert.ok(css.includes('flex: 0 0 108px') && css.includes('aspect-ratio: 1 / 1'));
        assert.ok(css.includes('flex-direction: column') && css.includes('width: 54px') && css.includes('width: 62px'));
        assert.ok(db.includes('data-kdb-open-prayer="1"') && db.includes('<small>Peace</small>'));
    });
    await t.test('3. Top-right collapsible Crew Role pill (collapsed by default) & fog-portal-v243 parity', () => {
        assert.ok(db.includes('aria-expanded="false"') && db.includes('data-kdb-role-toggle="1"'));
        assert.ok(css.includes('top: calc(max(10px, env(safe-area-inset-top, 10px)) + 42px)'));
        assert.ok(sw.includes("CACHE_NAME = 'fog-portal-v243'"));
    });
});
