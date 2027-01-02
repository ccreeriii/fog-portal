'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('v256 (1): Worship Hub offline-capable modals carry data-koinonia-offline-control="1" so offline playback & cleanup work without internet', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const lines = html.split('\n');
    const requiredModals = [
        'worshipSetlistDetailModal',
        'worshipOfflineManagerModal',
        'worshipStudioModal'
    ];
    for (const id of requiredModals) {
        const line = lines.find((l) => l.includes(`id="${id}"`) || l.includes(`id='${id}'`));
        assert.ok(line, `Expected #${id} in public/index.html`);
        assert.ok(
            line.includes('data-koinonia-offline-control="1"'),
            `#${id} must include data-koinonia-offline-control="1" so OfflineManager allows Stage Player & Storage Manager clicks offline`
        );
    }

    const appJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'app.js'), 'utf8');
    assert.ok(
        appJs.includes("closest('[data-koinonia-offline-control]')"),
        'public/js/app.js must continue allowing [data-koinonia-offline-control] inside isSafeOfflineReadInteraction'
    );

    const swJs = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    assert.ok(swJs.includes("CACHE_NAME = 'fog-portal-v259'"), 'sw.js version anchor present');
    assert.ok(swJs.includes('fog-worship-audio-offline-v1'), 'sw.js must preserve fog-worship-audio-offline-v1');
});
