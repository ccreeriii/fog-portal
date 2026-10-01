const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const html = fs.readFileSync(
    path.join(ROOT, 'public/index.html'),
    'utf8'
);

const css = fs.readFileSync(
    path.join(ROOT, 'public/css/portal-portrait-polish.css'),
    'utf8'
);

const portrait = fs.readFileSync(
    path.join(ROOT, 'public/js/campfire-carry-portrait.js'),
    'utf8'
);

const sw = fs.readFileSync(
    path.join(ROOT, 'public/sw.js'),
    'utf8'
);

test(
    'portrait V4 publishes coherently without bumping the service-worker generation',
    () => {
        assert.match(
            html,
            /portal-portrait-polish\.css\?v=11/
        );

        assert.match(
            html,
            /campfire-carry-portrait\.js\?v=11/
        );

        assert.match(
            sw,
            /portal-portrait-polish\.css\?v=11/
        );

        assert.match(
            sw,
            /campfire-carry-portrait\.js\?v=11/
        );

        assert.match(
            sw,
            /const CACHE_NAME = 'fog-portal-v119';/
        );
    }
);

test(
    'real Carry presentation readiness preserves Claim and Recover fallbacks',
    () => {
        const start =
            portrait.indexOf(
                'function controllerGameplayReady()'
            );

        const end =
            portrait.indexOf(
                'function syncControllerStateLocation()',
                start
            );

        assert.ok(
            start >= 0 &&
            end > start,
            'controllerGameplayReady helper must exist'
        );

        const helper =
            portrait.slice(
                start,
                end
            );

        assert.match(
            helper,
            /campfireCarryFlameController/
        );

        assert.match(
            helper,
            /campfireCarryFlameRole/
        );

        assert.match(
            helper,
            /campfireChallengeControllerClaim/
        );

        assert.match(
            helper,
            /campfireChallengeControllerRecover/
        );

        assert.match(
            helper,
            /ownsKeeper/
        );

        assert.match(
            helper,
            /fallbackVisible/
        );

        assert.match(
            helper,
            /\\bYOU\\b/
        );

        assert.doesNotMatch(
            helper,
            /campfire-live-controller-state--active/
        );
    }
);

test(
    'usable Carry player state removes the obsolete live engine from mobile layout',
    () => {
        assert.match(
            css,
            /CARRY PORTRAIT V4 — LIVE SHELL REMOVAL/
        );

        assert.match(
            css,
            /carry-portrait-has-controller[\s\S]*#campfireChallengeLiveEngine:not\(\[hidden\]\)[\s\S]*display:\s*none\s*!important/
        );

        assert.match(
            css,
            /carry-portrait-has-controller[\s\S]*#campfireChallengeControllerConsole[\s\S]*display:\s*none\s*!important/
        );

        assert.match(
            css,
            /carry-portrait-has-controller[\s\S]*#campfireChallengeLiveFeedback[\s\S]*display:\s*none\s*!important/
        );
    }
);

test(
    'real Carry controller is ordered as header game mission note controls',
    () => {
        assert.match(
            css,
            /carry-flame-controller__header[\s\S]*order:\s*1\s*!important/
        );

        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*order:\s*2\s*!important/
        );

        assert.match(
            css,
            /carry-flame-soul-note[\s\S]*order:\s*3\s*!important/
        );

        assert.match(
            css,
            /carry-flame-gamepad[\s\S]*order:\s*4\s*!important/
        );
    }
);

test(
    'the playable controller viewport is square and the real canvas fills it',
    () => {
        assert.match(
            css,
            /carry-flame-viewport--controller[\s\S]*aspect-ratio:\s*1\s*\/\s*1\s*!important/
        );

        assert.match(
            css,
            /#campfireCarryFlameControllerCanvas[\s\S]*position:\s*absolute\s*!important/
        );

        assert.match(
            css,
            /#campfireCarryFlameControllerCanvas[\s\S]*width:\s*100%\s*!important[\s\S]*height:\s*100%\s*!important/
        );
    }
);
