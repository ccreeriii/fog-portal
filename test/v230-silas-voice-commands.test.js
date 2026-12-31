'use strict';

/**
 * FOG Portal v230 — Silas AI v2 Voice Commands & Optional Spoken Replies +
 * fog-portal-v244 Precache Parity, FAQ Sync & Exact 31 Koinonia Tables
 * test/v230-silas-voice-commands.test.js
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const fsp = fs.promises;
const ROOT = path.resolve(__dirname, '..');

const { FAQ_ASSET_VERSION, renderFaqPageHtml } = require('../lib/help-faq');

function allSql(database, sql, params = []) {
    return new Promise((resolve, reject) => {
        database.all(sql, params, (error, rows) => (error ? reject(error) : resolve(rows || [])));
    });
}

function closeDatabase(database) {
    return new Promise((resolve, reject) => {
        database.close(error => (error ? reject(error) : resolve()));
    });
}

/**
 * Lightweight mocked DOM + browser sandbox to exercise public/js/silas-ai.js
 * directly without external browser dependencies.
 */
function createMockSilasEnvironment({
    speechRecognitionCtor = null,
    useWebkitRecognition = false,
    speechSynthesis = null,
    speechUtteranceCtor = null,
    initialStorage = {},
    navigatorLanguage = 'en-PH',
    fetchImpl = null
} = {}) {
    const silasSrc = fs.readFileSync(path.join(ROOT, 'public', 'js', 'silas-ai.js'), 'utf8');

    const storageMap = new Map(Object.entries(initialStorage));
    const localStorage = {
        getItem(key) {
            return storageMap.has(key) ? storageMap.get(key) : null;
        },
        setItem(key, val) {
            storageMap.set(String(key), String(val));
        },
        removeItem(key) {
            storageMap.delete(key);
        }
    };

    const windowListeners = new Map();
    const docListeners = new Map();
    const tabListeners = new Map();
    const rootListeners = new Map();

    const inputEl = {
        id: 'aiChatInput',
        value: ''
    };
    const historyEl = {
        id: 'aiChatHistory',
        scrollTop: 0,
        scrollHeight: 120
    };

    let rootInnerHtml = '';
    const rootEl = {
        id: 'silasV2Root',
        get innerHTML() {
            return rootInnerHtml;
        },
        set innerHTML(val) {
            rootInnerHtml = String(val || '');
            const valueMatch = rootInnerHtml.match(/id="aiChatInput"[^>]*value="([^"]*)"/);
            if (valueMatch) {
                inputEl.value = valueMatch[1]
                    .replace(/&quot;/g, '"')
                    .replace(/&#39;/g, "'")
                    .replace(/&lt;/g, '<')
                    .replace(/&gt;/g, '>')
                    .replace(/&amp;/g, '&');
            }
        },
        addEventListener(type, fn) {
            if (!rootListeners.has(type)) rootListeners.set(type, []);
            rootListeners.get(type).push(fn);
        },
        querySelector(sel) {
            if (sel === '#aiChatInput') return inputEl;
            if (sel === '#aiChatHistory') return historyEl;
            return null;
        }
    };

    let tabInnerHtml = '';
    const tabEl = {
        id: 'aiAssistantTab',
        classList: {
            contains() {
                return false;
            }
        },
        get innerHTML() {
            return tabInnerHtml;
        },
        set innerHTML(val) {
            tabInnerHtml = String(val || '');
        },
        querySelector(sel) {
            if (sel === '#silasV2Root' && tabInnerHtml.includes('silasV2Root')) return rootEl;
            return null;
        },
        addEventListener(type, fn) {
            if (!tabListeners.has(type)) tabListeners.set(type, []);
            tabListeners.get(type).push(fn);
        }
    };

    const document = {
        readyState: 'complete',
        hidden: false,
        body: {
            appendChild() {}
        },
        getElementById(id) {
            if (id === 'aiAssistantTab') return tabEl;
            if (id === 'silasV2Root') return tabInnerHtml.includes('silasV2Root') ? rootEl : null;
            if (id === 'aiChatInput') return inputEl;
            if (id === 'aiChatHistory') return historyEl;
            return null;
        },
        createElement() {
            return {
                classList: { add() {}, remove() {} },
                setAttribute() {},
                addEventListener() {}
            };
        },
        addEventListener(type, fn) {
            if (!docListeners.has(type)) docListeners.set(type, []);
            docListeners.get(type).push(fn);
        }
    };

    const fetchCalls = [];
    const defaultFetch = async (url, init = {}) => {
        fetchCalls.push({ url, init });
        if (url === '/api/ai/chat') {
            const parsed = JSON.parse(init.body || '{}');
            return {
                ok: true,
                status: 200,
                async json() {
                    return {
                        success: true,
                        reply: `**Turnout Summary** for \`${parsed.message}\` — see https://fogmin.site/events`,
                        tools_called: ['get_event_turnout_stats'],
                        mode: 'gemini',
                        model: parsed.model || 'gemini-3.5-flash-lite',
                        model_label: '3.5 Flash-Lite'
                    };
                }
            };
        }
        return {
            ok: true,
            status: 200,
            async json() {
                return {
                    success: true,
                    mode: 'gemini',
                    authorized_tools: ['get_event_turnout_stats', 'get_portal_help_guide']
                };
            }
        };
    };

    let switchTabCalls = [];
    let logoutCalls = 0;

    const sandboxWindow = {
        navigator: {
            onLine: true,
            language: navigatorLanguage
        },
        localStorage,
        authReady: Promise.resolve(),
        switchTab(tabId) {
            switchTabCalls.push(tabId);
        },
        logout() {
            logoutCalls += 1;
        },
        addEventListener(type, fn) {
            if (!windowListeners.has(type)) windowListeners.set(type, []);
            windowListeners.get(type).push(fn);
        }
    };

    if (speechRecognitionCtor) {
        if (useWebkitRecognition) {
            sandboxWindow.webkitSpeechRecognition = speechRecognitionCtor;
        } else {
            sandboxWindow.SpeechRecognition = speechRecognitionCtor;
        }
    }
    if (speechSynthesis) {
        sandboxWindow.speechSynthesis = speechSynthesis;
    }
    if (speechUtteranceCtor) {
        sandboxWindow.SpeechSynthesisUtterance = speechUtteranceCtor;
    }

    const context = vm.createContext({
        window: sandboxWindow,
        document,
        fetch: fetchImpl || defaultFetch,
        console,
        Promise,
        Set,
        Map,
        Number,
        String,
        Boolean,
        Array,
        Object,
        JSON
    });

    vm.runInContext(silasSrc, context, { filename: 'public/js/silas-ai.js' });

    function triggerRootClick(attrs) {
        const handlers = rootListeners.get('click') || [];
        const fakeTarget = {
            closest(selector) {
                const match = selector.match(/^\[([a-z0-9-]+)\]$/i);
                if (!match) return null;
                const attrName = match[1];
                if (Object.prototype.hasOwnProperty.call(attrs, attrName)) {
                    return {
                        getAttribute(name) {
                            return attrs[name] != null ? String(attrs[name]) : null;
                        }
                    };
                }
                return null;
            }
        };
        const evt = {
            target: fakeTarget,
            preventDefault() {}
        };
        for (const fn of handlers) fn(evt);
    }

    function dispatchWindowEvent(type) {
        for (const fn of (windowListeners.get(type) || [])) fn({ type });
    }

    return {
        window: sandboxWindow,
        document,
        silas: sandboxWindow.SilasAiV2,
        inputEl,
        getRootHtml: () => rootInnerHtml,
        storageMap,
        fetchCalls,
        triggerRootClick,
        dispatchWindowEvent,
        getSwitchTabCalls: () => switchTabCalls,
        getLogoutCalls: () => logoutCalls
    };
}

async function inspectKoinoniaTableCount() {
    const temporaryRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'fog-v230-tables-'));
    let application;
    const previousNodePath = process.env.NODE_PATH;

    try {
        await fsp.cp(path.join(ROOT, 'lib'), path.join(temporaryRoot, 'lib'), { recursive: true });
        await fsp.cp(path.join(ROOT, 'routes'), path.join(temporaryRoot, 'routes'), { recursive: true });
        await fsp.mkdir(path.join(temporaryRoot, 'public'), { recursive: true });
        for (const directory of ['terms', 'privacy']) {
            await fsp.cp(path.join(ROOT, 'public', directory), path.join(temporaryRoot, 'public', directory), { recursive: true });
        }

        const nodeModulesDir = path.join(ROOT, 'node_modules');
        process.env.NODE_PATH = previousNodePath
            ? `${nodeModulesDir}${path.delimiter}${previousNodePath}`
            : nodeModulesDir;
        Module._initPaths();

        const serverSource = await fsp.readFile(path.join(ROOT, 'server.js'), 'utf8');
        const exportHook = [
            'module.exports = {',
            '    db,',
            '    ready: applyDeterministicRuntimeMigration()',
            '};'
        ].join('\n');
        const isolatedSource = serverSource
            .replace('void runDatabaseBackup();', 'void Promise.resolve();')
            .replace(
                'setInterval(() => { void runDatabaseBackup(); }, 1000 * 60 * 60);',
                'setInterval(() => {}, 1000 * 60 * 60).unref();'
            )
            .replace(
                "cron.schedule('0 9 * * 1',",
                "((expression, task, options) => ({ stop() {} }))('0 9 * * 1',"
            )
            .replace('startServerAfterRuntimeSchemaReady();', exportHook);

        const isolatedServerPath = path.join(temporaryRoot, 'server.js');
        await fsp.writeFile(isolatedServerPath, isolatedSource);

        application = require(isolatedServerPath);
        await application.ready;

        const rows = await allSql(
            application.db,
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'koinonia_%' ORDER BY name ASC`
        );
        return rows.length;
    } finally {
        if (application && application.db) {
            await closeDatabase(application.db).catch(() => {});
        }
        if (previousNodePath === undefined) delete process.env.NODE_PATH;
        else process.env.NODE_PATH = previousNodePath;
        Module._initPaths();
        await fsp.rm(temporaryRoot, {
            recursive: true,
            force: true,
            maxRetries: 5,
            retryDelay: 100
        }).catch(() => {});
    }
}

// =========================================================================
// 1. SILAS AI v2 VOICE INPUT, TTS, CLEANUP & XSS SAFETY
// =========================================================================
test('v230 (1): Feature detection, graceful unsupported fallback, stripMarkdownForSpeech, delegated voice->submit flow & TTS cancel cleanup', async () => {
    // 1A. Unsupported browser (no SpeechRecognition, no speechSynthesis): hidden/disabled cleanly, zero errors
    const unsupportedEnv = createMockSilasEnvironment();
    assert.equal(unsupportedEnv.silas.isVoiceInputSupported(), false);
    assert.equal(unsupportedEnv.silas.isSpeechSynthesisSupported(), false);
    assert.equal(unsupportedEnv.silas.isReadAloudEnabled(), false);

    const unsupportedHtml = unsupportedEnv.getRootHtml();
    assert.ok(
        /data-silas-voice-toggle="1"[^>]*hidden[^>]*disabled/.test(unsupportedHtml),
        'Voice button must be hidden and disabled when SpeechRecognition is unsupported'
    );
    assert.ok(
        /data-silas-tts-toggle="1"[^>]*hidden[^>]*disabled/.test(unsupportedHtml),
        'TTS toggle must be hidden and disabled when speechSynthesis is unsupported'
    );
    assert.equal(unsupportedEnv.silas.startVoiceRecognition(), false);
    assert.equal(unsupportedEnv.silas.toggleReadAloud(), false);
    assert.equal(unsupportedEnv.silas.speakText('Hello world'), false);

    // 1B. stripMarkdownForSpeech cleans bullets, bold asterisks, URLs, and code ticks
    const cleaned = unsupportedEnv.silas.stripMarkdownForSpeech(
        '### Summary\n- **Fire Night 2026**: `42 arrived` (see https://fogmin.site/events)\n• Visit [Portal](https://fogmin.site/portal) and www.fogmin.site for details'
    );
    assert.equal(cleaned.includes('**'), false, 'Must strip bold asterisks');
    assert.equal(cleaned.includes('`'), false, 'Must strip inline code backticks');
    assert.equal(cleaned.includes('https://'), false, 'Must strip https URLs');
    assert.equal(cleaned.includes('www.fogmin.site'), false, 'Must strip www URLs');
    assert.equal(cleaned.includes('###'), false, 'Must strip markdown heading hashes');
    assert.ok(cleaned.includes('Fire Night 2026'), 'Must preserve human-readable content');
    assert.ok(cleaned.includes('42 arrived'), 'Must preserve code text cleanly');
    assert.ok(cleaned.includes('Portal'), 'Must preserve markdown link label');

    // 1C. Full mocked webkitSpeechRecognition + speechSynthesis lifecycle
    const recognitionInstances = [];
    class MockSpeechRecognition {
        constructor() {
            this.interimResults = false;
            this.continuous = true;
            this.maxAlternatives = 0;
            this.lang = '';
            this.started = false;
            this.aborted = false;
            this.stopped = false;
            recognitionInstances.push(this);
        }
        start() {
            this.started = true;
        }
        stop() {
            this.stopped = true;
        }
        abort() {
            this.aborted = true;
        }
    }

    const spokenUtterances = [];
    let cancelCount = 0;
    const mockSpeechSynthesis = {
        cancel() {
            cancelCount += 1;
        },
        speak(utterance) {
            spokenUtterances.push(utterance);
        }
    };
    class MockUtterance {
        constructor(text) {
            this.text = text;
            this.lang = '';
            this.rate = 1;
            this.pitch = 1;
            this.onend = null;
            this.onerror = null;
        }
    }

    const env = createMockSilasEnvironment({
        speechRecognitionCtor: MockSpeechRecognition,
        useWebkitRecognition: true,
        speechSynthesis: mockSpeechSynthesis,
        speechUtteranceCtor: MockUtterance,
        navigatorLanguage: 'en-PH'
    });

    assert.equal(env.silas.isVoiceInputSupported(), true);
    assert.equal(env.silas.isSpeechSynthesisSupported(), true);
    // Read Aloud MUST be OFF by default
    assert.equal(env.silas.isReadAloudEnabled(), false);
    assert.ok(env.getRootHtml().includes('data-silas-voice-toggle="1"'));
    assert.ok(env.getRootHtml().includes('data-silas-tts-toggle="1"'));
    assert.ok(env.getRootHtml().includes('data-silas-speak-reply="0"'));

    // Toggle Read Aloud ON via delegated click -> persists in localStorage under fog_silas_tts
    env.triggerRootClick({ 'data-silas-tts-toggle': '1' });
    assert.equal(env.silas.isReadAloudEnabled(), true);
    assert.equal(env.storageMap.get('fog_silas_tts'), '1');

    // Start listening via delegated mic button click
    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    assert.equal(recognitionInstances.length, 1);
    const rec1 = recognitionInstances[0];
    assert.equal(rec1.started, true);
    assert.equal(rec1.interimResults, true);
    assert.equal(rec1.continuous, false);
    assert.equal(rec1.maxAlternatives, 1);
    assert.equal(rec1.lang, 'en-PH');
    assert.ok(env.getRootHtml().includes('is-listening'), 'Mic button must pulse with .is-listening');
    assert.ok(env.getRootHtml().includes('🎙️ Listening… speak your question'), 'Must display live listening status bar');

    // Interim transcript streams into Silas input box in real time
    rec1.onresult({
        results: [{ isFinal: false, 0: { transcript: 'Show latest event' } }]
    });
    assert.equal(env.inputEl.value, 'Show latest event');
    assert.equal(env.fetchCalls.length, 0, 'Interim result must not submit prematurely');

    // Final transcript auto-submits to /api/ai/chat and speaks reply when Read Aloud is ON
    rec1.onresult({
        results: [{ isFinal: true, 0: { transcript: 'Show latest event turnout' } }]
    });
    await new Promise(resolve => setImmediate(resolve));

    const chatCalls = env.fetchCalls.filter(c => c.url === '/api/ai/chat');
    assert.equal(chatCalls.length, 1, 'Final voice result must automatically submit message');
    assert.equal(JSON.parse(chatCalls[0].init.body).message, 'Show latest event turnout');
    assert.equal(spokenUtterances.length, 1, 'Read Aloud ON must automatically speak the Silas reply');
    assert.equal(spokenUtterances[0].text.includes('https://'), false, 'Spoken reply must strip URLs');
    assert.equal(spokenUtterances[0].text.includes('**'), false, 'Spoken reply must strip markdown bold');
    assert.equal(spokenUtterances[0].text.includes('`'), false, 'Spoken reply must strip code ticks');

    // Interrupted / canceled utterance errors must be ignored silently without throwing
    assert.doesNotThrow(() => {
        spokenUtterances[0].onerror({ error: 'interrupted' });
        spokenUtterances[0].onerror({ error: 'canceled' });
    });

    // Toggling Read Aloud OFF cancels active speech and persists '0'
    const cancelsBeforeOff = cancelCount;
    env.triggerRootClick({ 'data-silas-tts-toggle': '1' });
    assert.equal(env.silas.isReadAloudEnabled(), false);
    assert.equal(env.storageMap.get('fog_silas_tts'), '0');
    assert.ok(cancelCount > cancelsBeforeOff, 'Toggling Read Aloud off must call speechSynthesis.cancel()');

    // Replay button on Silas reply bubble speaks that reply on demand even when auto Read Aloud is off
    const cancelsBeforeReplay = cancelCount;
    env.triggerRootClick({ 'data-silas-speak-reply': '2' });
    assert.ok(cancelCount > cancelsBeforeReplay, 'Replay must call speechSynthesis.cancel() before speaking');
    assert.equal(spokenUtterances.length, 2);

    // Safe error handling: not-allowed, no-speech, network, aborted
    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    recognitionInstances[1].onerror({ error: 'not-allowed' });
    assert.ok(env.getRootHtml().includes('Microphone permission was blocked. Please allow mic access or type your question.'));

    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    recognitionInstances[2].onerror({ error: 'no-speech' });
    assert.ok(env.getRootHtml().includes('Didn&#39;t catch that — tap the mic to try again.'));

    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    assert.doesNotThrow(() => recognitionInstances[3].onerror({ error: 'network' }));
    assert.ok(env.getRootHtml().includes('Voice recognition network error'));

    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    assert.doesNotThrow(() => recognitionInstances[4].onerror({ error: 'aborted' }));

    // Auto-stop cleanup on tab switch, logout, and pagehide
    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    const recSwitch = recognitionInstances[5];
    const cancelsBeforeSwitch = cancelCount;
    env.window.switchTab('homeTab');
    assert.equal(recSwitch.aborted, true, 'Leaving Silas tab must abort active SpeechRecognition');
    assert.ok(cancelCount > cancelsBeforeSwitch, 'Leaving Silas tab must cancel speechSynthesis');

    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    const recLogout = recognitionInstances[6];
    const cancelsBeforeLogout = cancelCount;
    env.window.logout();
    assert.equal(recLogout.aborted, true, 'Logging out must abort active SpeechRecognition');
    assert.ok(cancelCount > cancelsBeforeLogout, 'Logging out must cancel speechSynthesis');
    assert.equal(env.getLogoutCalls(), 1);

    env.triggerRootClick({ 'data-silas-voice-toggle': '1' });
    const recUnload = recognitionInstances[7];
    const cancelsBeforeUnload = cancelCount;
    env.dispatchWindowEvent('pagehide');
    assert.equal(recUnload.aborted, true, 'Page unload (pagehide) must abort active SpeechRecognition');
    assert.ok(cancelCount > cancelsBeforeUnload, 'Page unload (pagehide) must cancel speechSynthesis');

    // Static XSS, delegated handlers & mobile anti-zoom CSS checks
    const silasJs = fs.readFileSync(path.join(ROOT, 'public', 'js', 'silas-ai.js'), 'utf8');
    const silasCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'silas-ai.css'), 'utf8');
    assert.equal(/\bon(?:click|submit|change|input|keydown|keyup)\s*=/i.test(silasJs), false, 'silas-ai.js must have ZERO inline event handlers');
    assert.ok(silasJs.includes('function escapeHtml('), 'silas-ai.js must retain escapeHtml()');
    assert.ok(silasJs.includes('data-silas-voice-toggle'), 'silas-ai.js must use delegated data-silas-voice-toggle');
    assert.ok(silasJs.includes('data-silas-tts-toggle'), 'silas-ai.js must use delegated data-silas-tts-toggle');
    assert.ok(silasJs.includes('data-silas-speak-reply'), 'silas-ai.js must use delegated data-silas-speak-reply');
    assert.ok(silasCss.includes('font-size: 16px;'), 'silas-ai.css must preserve font-size: 16px mobile anti-zoom rule');
    assert.ok(silasCss.includes('.silas-voice-btn.is-listening'), 'silas-ai.css must style listening pulse state');
});

// =========================================================================
// 2. fog-portal-v244 SW PARITY, FAQ SYNC & EXACT 31 KOINONIA TABLES
// =========================================================================
test('v230 (2): fog-portal-v244 SW Parity, FAQ_ASSET_VERSION 230, Zero Stale ?v=229 Refs, v189 CSS Guardrail & Exact 31 Koinonia Tables', async () => {
    const koinoniaTableCount = await inspectKoinoniaTableCount();
    assert.equal(koinoniaTableCount, 31, `Expected exact 31 koinonia_* tables, found ${koinoniaTableCount}`);

    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
    const playHtml = fs.readFileSync(path.join(ROOT, 'public', 'play.html'), 'utf8');
    const playJoinHtml = fs.readFileSync(path.join(ROOT, 'public', 'play-join.html'), 'utf8');
    const faqHtml = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'index.html'), 'utf8');
    const faqJs = fs.readFileSync(path.join(ROOT, 'public', 'faq', 'faq.js'), 'utf8');
    const ehCss = fs.readFileSync(path.join(ROOT, 'public', 'css', 'ember-haven-3d.css'), 'utf8');

    assert.ok(sw.includes("const CACHE_NAME = 'fog-portal-v244';"), 'public/sw.js must use fog-portal-v244');
    assert.ok(sw.includes("'/css/silas-ai.css?v=244'"), 'public/sw.js must precache /css/silas-ai.css?v=244');
    assert.ok(sw.includes("'/js/silas-ai.js?v=244'"), 'public/sw.js must precache /js/silas-ai.js?v=244');
    assert.ok(indexHtml.includes('/css/silas-ai.css?v=244'), 'public/index.html must load /css/silas-ai.css?v=244');
    assert.ok(indexHtml.includes('/js/silas-ai.js?v=244'), 'public/index.html must load /js/silas-ai.js?v=244');

    assert.equal(sw.includes('?v=229'), false, 'public/sw.js must have zero stale ?v=229 refs');
    assert.equal(indexHtml.includes('?v=229'), false, 'public/index.html must have zero stale ?v=229 refs');
    assert.equal(playHtml.includes('?v=229'), false, 'public/play.html must have zero stale ?v=229 refs');
    assert.equal(playJoinHtml.includes('?v=229'), false, 'public/play-join.html must have zero stale ?v=229 refs');

    const jsDir = path.join(ROOT, 'public', 'js');
    for (const fileName of fs.readdirSync(jsDir).filter(n => n.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(jsDir, fileName), 'utf8');
        assert.equal(src.includes('?v=229'), false, `public/js/${fileName} must have zero stale ?v=229 refs`);
    }

    assert.equal(FAQ_ASSET_VERSION, '244', 'FAQ_ASSET_VERSION must be 231');
    assert.ok(faqJs.includes('?v=244'), 'public/faq/faq.js must reference ?v=244');
    assert.ok(faqHtml.includes('Synced · v244'), 'public/faq/index.html must show Synced · v244');
    assert.ok(faqHtml.includes('silas-voice-commands'), 'FAQ must include Silas Voice Commands entry');
    assert.ok(faqHtml.includes('Read Aloud'), 'FAQ must document Read Aloud toggle');
    assert.equal(faqHtml, renderFaqPageHtml({ authenticated: false }), 'public/faq/index.html must match renderFaqPageHtml() byte-for-byte');

    // v189 CSS guardrail intact
    const landIdx = ehCss.indexOf('@media (orientation: landscape) and (max-height: 540px)');
    assert.ok(landIdx > 0, 'ember-haven-3d.css must contain landscape media query');
    assert.equal(
        ehCss.slice(landIdx).includes('margin-left: auto'),
        false,
        'v189 CSS guardrail: zero margin-left: auto after landscape media query'
    );
});
