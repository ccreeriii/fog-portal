/* ==========================================================================
   FOG Portal Sprint 4A (v133) — Silas AI v2 Frontend
   Gemini Function Calling · Role-Aware Chips · Super Admin Budget Modal
   Strict XSS Safety: escapeHtml() + delegated data-silas-* handlers
   ========================================================================== */
(function (window, document) {
    'use strict';

    const MAX_HISTORY_MESSAGES = 6;
    const MODEL_STORAGE_KEY = 'fog_silas_model';
    const TTS_STORAGE_KEY = 'fog_silas_tts';

    const DEFAULT_MODEL_CATALOG = Object.freeze([
        Object.freeze({
            id: 'gemini-3.5-flash-lite',
            label: '3.5 Flash-Lite',
            shortLabel: '⚡ Fast',
            badge: 'Fast · Economy',
            description: 'Fastest & lowest cost ($0.30/$2.50 per 1M tokens) for everyday lookups.'
        }),
        Object.freeze({
            id: 'gemini-4-hydrogen',
            label: '4 Hydrogen',
            shortLabel: '🧠 Deep',
            badge: 'Deep · Reasoning',
            description: 'Higher-intelligence Gemini 4 reasoning ($1.50/$7.50 per 1M tokens) for multi-tool analysis.'
        })
    ]);

    const TOOL_LABELS = Object.freeze({
        get_event_turnout_stats: 'Event Turnout Stats',
        get_embercare_drift_summary: 'FlameKeep Drift',
        get_multisite_community_summary: 'Multi-Site & Affiliation',
        get_forms_analytics_summary: 'FOG Forms',
        get_equip_training_progress: 'FOG Equip LMS',
        get_iec_center_schedule: 'IEC Schedule',
        get_portal_help_guide: 'Portal Guide'
    });

    const QUICK_PROMPTS = Object.freeze([
        {
            tool: 'get_multisite_community_summary',
            label: '📍 Multi-Site & Affiliation Breakdown',
            prompt: 'Show a multi-site breakdown of active sites, member affiliations (FOG members, exploring, visiting guests), and event turnout per site.'
        },
        {
            tool: 'get_event_turnout_stats',
            label: '📊 Latest event turnout',
            prompt: 'Show the latest event attendance and turnout stats.'
        },
        {
            tool: 'get_embercare_drift_summary',
            label: '🔥 Who\'s drifting in FlameKeep?',
            prompt: 'Who is drifting in FlameKeep right now?'
        },
        {
            tool: 'get_embercare_drift_summary',
            label: '🎂 Upcoming birthdays',
            prompt: 'Show upcoming birthdays in FlameKeep for the next 14 days.'
        },
        {
            tool: 'get_forms_analytics_summary',
            label: '📝 2027 Facilitator sign-ups',
            prompt: 'Summarize the 2027 Facilitator Sign-Up form responses and branches.'
        },
        {
            tool: 'get_equip_training_progress',
            label: '🎓 FOG Equip training status',
            prompt: 'What is our current FOG Equip facilitator training progress?'
        },
        {
            tool: 'get_iec_center_schedule',
            label: '📅 Upcoming IEC Center schedule',
            prompt: 'Show the upcoming IEC Center bookings and events for the next 14 days.'
        },
        {
            tool: 'get_portal_help_guide',
            label: '💡 Portal workflow guide',
            prompt: 'How do FOG Equip and FlameKeep work in the portal?'
        }
    ]);

    const state = {
        mounted: false,
        sending: false,
        status: null,
        selectedModel: '',
        history: [], // [{ role: 'user'|'model', text: '...' }]
        messages: [], // [{ sender: 'user'|'ai', text: '...', tools: [], mode: '', model: '', modelLabel: '' }]
        budgetModalOpen: false,
        usageLoading: false,
        usageData: null,
        savingSettings: false,
        settingsNotice: '',
        settingsError: '',
        voiceListening: false,
        voiceStatus: '',
        voiceError: '',
        voiceInterim: '',
        ttsEnabled: false,
        speakingIndex: -1
    };

    let activeRecognition = null;
    let voiceCancelledByUser = false;
    let lifecycleBound = false;

    function readStoredTts() {
        try {
            const raw = window.localStorage ? window.localStorage.getItem(TTS_STORAGE_KEY) : '';
            return raw === '1' || raw === 'true';
        } catch {
            return false;
        }
    }

    function writeStoredTts(enabled) {
        try {
            if (window.localStorage) {
                window.localStorage.setItem(TTS_STORAGE_KEY, enabled ? '1' : '0');
            }
        } catch {
            // Ignore storage errors in private browsing or restricted contexts
        }
    }

    function getSpeechRecognitionCtor() {
        if (typeof window.SpeechRecognition === 'function') return window.SpeechRecognition;
        if (typeof window.webkitSpeechRecognition === 'function') return window.webkitSpeechRecognition;
        return null;
    }

    function isVoiceInputSupported() {
        return typeof getSpeechRecognitionCtor() === 'function';
    }

    function isSpeechSynthesisSupported() {
        return Boolean(
            window.speechSynthesis &&
            typeof window.speechSynthesis.speak === 'function' &&
            typeof window.speechSynthesis.cancel === 'function'
        );
    }

    function isReadAloudEnabled() {
        return Boolean(state.ttsEnabled);
    }

    function stripMarkdownForSpeech(rawText) {
        return String(rawText == null ? '' : rawText)
            .replace(/```[\s\S]*?```/g, ' ')
            .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
            .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
            .replace(/https?:\/\/[^\s)]+/gi, '')
            .replace(/\bwww\.[^\s)]+/gi, '')
            .replace(/`([^`]+)`/g, '$1')
            .replace(/\*\*([^*]+)\*\*/g, '$1')
            .replace(/__([^_]+)__/g, '$1')
            .replace(/\*([^*\n]+)\*/g, '$1')
            .replace(/^\s*#{1,6}\s+/gm, '')
            .replace(/^\s*[-*•]\s+/gm, '')
            .replace(/[*_`~#>]/g, '')
            .replace(/\r?\n+/g, '. ')
            .replace(/\.\s*\./g, '.')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function cancelSpeech() {
        state.speakingIndex = -1;
        if (!isSpeechSynthesisSupported()) return;
        try {
            window.speechSynthesis.cancel();
        } catch {
            // Ignore speechSynthesis cancel errors in restricted browsers
        }
    }

    function speakText(rawText, messageIndex = -1) {
        if (!isSpeechSynthesisSupported()) return false;
        const cleanText = stripMarkdownForSpeech(rawText);
        if (!cleanText) return false;

        cancelSpeech();

        try {
            const UtteranceCtor = window.SpeechSynthesisUtterance;
            const utterance = typeof UtteranceCtor === 'function'
                ? new UtteranceCtor(cleanText)
                : { text: cleanText };
            utterance.lang = (window.navigator && window.navigator.language) || 'en-PH';
            utterance.rate = 1;
            utterance.pitch = 1;
            state.speakingIndex = Number.isInteger(messageIndex) ? messageIndex : -1;

            utterance.onend = () => {
                if (state.speakingIndex === messageIndex) {
                    state.speakingIndex = -1;
                }
            };
            utterance.onerror = (evt) => {
                const errCode = evt && evt.error ? String(evt.error).toLowerCase() : '';
                if (state.speakingIndex === messageIndex) {
                    state.speakingIndex = -1;
                }
                if (errCode === 'interrupted' || errCode === 'canceled' || errCode === 'cancelled') {
                    return;
                }
            };

            window.speechSynthesis.speak(utterance);
            return true;
        } catch {
            state.speakingIndex = -1;
            return false;
        }
    }

    function toggleReadAloud(forceValue) {
        if (!isSpeechSynthesisSupported()) {
            state.ttsEnabled = false;
            return false;
        }
        const next = typeof forceValue === 'boolean' ? forceValue : !state.ttsEnabled;
        state.ttsEnabled = next;
        writeStoredTts(next);
        if (!next) {
            cancelSpeech();
        }
        renderShell();
        return next;
    }

    function stopVoiceRecognition({ silent = true, rerender = true } = {}) {
        const rec = activeRecognition;
        activeRecognition = null;
        voiceCancelledByUser = true;
        const wasListening = state.voiceListening;
        state.voiceListening = false;
        state.voiceInterim = '';
        if (silent) {
            state.voiceStatus = '';
        }
        if (rec) {
            try {
                if (typeof rec.abort === 'function') rec.abort();
                else if (typeof rec.stop === 'function') rec.stop();
            } catch {
                // Ignore abort errors if recognition already ended
            }
        }
        if (rerender && (wasListening || silent)) {
            renderShell();
        }
    }

    function startVoiceRecognition() {
        if (!isVoiceInputSupported() || state.sending || isOfflineNow()) {
            return false;
        }
        if (state.voiceListening) {
            stopVoiceRecognition({ silent: true, rerender: true });
            return false;
        }

        const RecognitionCtor = getSpeechRecognitionCtor();
        if (!RecognitionCtor) return false;

        cancelSpeech();
        voiceCancelledByUser = false;
        state.voiceError = '';
        state.voiceInterim = '';
        state.voiceStatus = '🎙️ Listening… speak your question';

        let recognition;
        try {
            recognition = new RecognitionCtor();
            recognition.interimResults = true;
            recognition.continuous = false;
            recognition.maxAlternatives = 1;
            recognition.lang = (window.navigator && window.navigator.language) || 'en-PH';
        } catch {
            state.voiceListening = false;
            state.voiceStatus = '';
            state.voiceError = 'Voice input is unavailable in this browser.';
            renderShell();
            return false;
        }

        let submittedThisTurn = false;
        activeRecognition = recognition;
        state.voiceListening = true;
        renderShell();

        recognition.onresult = (event) => {
            if (activeRecognition !== recognition) return;
            const results = event && event.results ? event.results : [];
            let interimText = '';
            let finalText = '';

            for (let i = 0; i < results.length; i += 1) {
                const res = results[i];
                const alt = res && res[0] ? res[0] : null;
                const transcript = alt && typeof alt.transcript === 'string' ? alt.transcript : '';
                if (!transcript) continue;
                if (res.isFinal) {
                    finalText += transcript;
                } else {
                    interimText += transcript;
                }
            }

            const liveText = (finalText || interimText).trim();
            state.voiceInterim = liveText;
            const input = document.getElementById('aiChatInput');
            if (input && liveText) {
                input.value = liveText;
            }

            const cleanFinal = finalText.trim();
            if (cleanFinal && !submittedThisTurn) {
                submittedThisTurn = true;
                activeRecognition = null;
                state.voiceListening = false;
                state.voiceStatus = '';
                state.voiceError = '';
                state.voiceInterim = '';
                try {
                    if (typeof recognition.stop === 'function') recognition.stop();
                } catch {
                    // Ignore stop errors after final result
                }
                if (input) input.value = '';
                sendMessage(cleanFinal);
            }
        };

        recognition.onerror = (event) => {
            if (activeRecognition !== recognition) return;
            const errCode = event && event.error ? String(event.error).toLowerCase() : '';
            activeRecognition = null;
            state.voiceListening = false;
            state.voiceStatus = '';
            state.voiceInterim = '';

            if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
                state.voiceError = 'Microphone permission was blocked. Please allow mic access or type your question.';
            } else if (errCode === 'no-speech') {
                state.voiceError = "Didn't catch that — tap the mic to try again.";
            } else if (errCode === 'network') {
                state.voiceError = 'Voice recognition network error — please check your connection or type your question.';
            } else if (errCode === 'aborted') {
                state.voiceError = '';
            } else if (!voiceCancelledByUser) {
                state.voiceError = "Didn't catch that — tap the mic to try again.";
            }
            renderShell();
        };

        recognition.onend = () => {
            if (activeRecognition !== recognition) return;
            activeRecognition = null;
            state.voiceListening = false;
            state.voiceStatus = '';
            state.voiceInterim = '';
            renderShell();
        };

        try {
            recognition.start();
            return true;
        } catch {
            activeRecognition = null;
            state.voiceListening = false;
            state.voiceStatus = '';
            state.voiceError = 'Could not start voice input. Please try again or type your question.';
            renderShell();
            return false;
        }
    }

    function toggleVoiceRecognition() {
        if (state.voiceListening) {
            stopVoiceRecognition({ silent: true, rerender: true });
            return false;
        }
        return startVoiceRecognition();
    }

    function cleanupVoiceAndSpeech() {
        stopVoiceRecognition({ silent: true, rerender: false });
        cancelSpeech();
    }

    function readStoredModel() {
        try {
            const raw = window.localStorage ? window.localStorage.getItem(MODEL_STORAGE_KEY) : '';
            return typeof raw === 'string' ? raw.trim() : '';
        } catch {
            return '';
        }
    }

    function writeStoredModel(modelId) {
        try {
            if (window.localStorage) {
                window.localStorage.setItem(MODEL_STORAGE_KEY, String(modelId || ''));
            }
        } catch {
            // Ignore storage errors in private browsing or restricted contexts
        }
    }

    function getAvailableModels() {
        if (state.status && Array.isArray(state.status.available_models) && state.status.available_models.length > 0) {
            return state.status.available_models;
        }
        return DEFAULT_MODEL_CATALOG;
    }

    function getDefaultModelId() {
        if (state.status && typeof state.status.default_model === 'string' && state.status.default_model.trim()) {
            return state.status.default_model.trim();
        }
        if (state.status && typeof state.status.model === 'string' && state.status.model.trim()) {
            return state.status.model.trim();
        }
        return 'gemini-3.5-flash-lite';
    }

    function resolveSelectedModel() {
        const models = getAvailableModels();
        const validIds = new Set(models.map(m => m && m.id).filter(Boolean));
        if (state.selectedModel && validIds.has(state.selectedModel)) {
            return state.selectedModel;
        }
        const stored = readStoredModel();
        if (stored && validIds.has(stored)) {
            state.selectedModel = stored;
            return stored;
        }
        const fallbackDefault = getDefaultModelId();
        if (validIds.has(fallbackDefault)) {
            state.selectedModel = fallbackDefault;
            return fallbackDefault;
        }
        const firstId = models[0] && models[0].id ? models[0].id : 'gemini-3.5-flash-lite';
        state.selectedModel = firstId;
        return firstId;
    }

    function selectModel(modelId) {
        const trimmed = String(modelId || '').trim();
        const models = getAvailableModels();
        if (!models.some(m => m && m.id === trimmed)) return;
        state.selectedModel = trimmed;
        writeStoredModel(trimmed);
        renderShell();
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * Strictly XSS-safe mini markdown renderer:
     * 1. Escapes all HTML characters first via escapeHtml().
     * 2. Applies only controlled inline **bold**, `code`, bullet styling, and <br>.
     */
    function formatSafeMarkdown(rawText) {
        const escaped = escapeHtml(rawText);
        const withBold = escaped.replace(/\*\*([^*\n]{1,200})\*\*/g, '<strong>$1</strong>');
        const withCode = withBold.replace(/`([^`\n]{1,120})`/g, '<code>$1</code>');
        const lines = withCode.split(/\r?\n/);
        return lines
            .map(line => {
                const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
                if (bulletMatch) {
                    return `<span class="silas-bullet">&bull; ${bulletMatch[1]}</span>`;
                }
                return line;
            })
            .join('<br>');
    }

    function formatUsd(val) {
        const num = Number(val);
        if (!Number.isFinite(num) || num < 0) return '$0.00';
        return `$${num.toFixed(2)}`;
    }

    function isSuperAdminClient() {
        if (state.status && typeof state.status.is_super_admin === 'boolean') {
            return state.status.is_super_admin;
        }
        return window.currentUser === 'celsocreeriii@gmail.com';
    }

    function isAdminLikeClient() {
        if (isSuperAdminClient()) return true;
        if (typeof window.hasPerm === 'function') {
            return Boolean(
                window.hasPerm('access_permissions') ||
                window.hasPerm('access_shepherd_lead')
            );
        }
        return false;
    }

    function resetMessagesToWelcome() {
        state.history = [];
        state.messages = [
            {
                sender: 'ai',
                text: 'Hello! I am **Silas**, your Fire of God pastoral-operations assistant. Ask me about your authorized ministry stats, forms, training progress, or portal workflows.',
                tools: [],
                mode: ''
            }
        ];
    }

    function ensureBudgetModalContainer() {
        let overlay = document.getElementById('silasBudgetModalOverlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'silasBudgetModalOverlay';
            overlay.className = 'silas-modal-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            overlay.setAttribute('aria-label', 'Silas AI Budget and Usage');
            document.body.appendChild(overlay);

            overlay.addEventListener('click', (evt) => {
                if (evt.target === overlay) {
                    closeBudgetModal();
                    return;
                }
                const actionEl = evt.target.closest('[data-silas-action]');
                if (!actionEl) return;
                const action = actionEl.getAttribute('data-silas-action');
                if (action === 'close-budget') {
                    evt.preventDefault();
                    closeBudgetModal();
                } else if (action === 'refresh-usage') {
                    evt.preventDefault();
                    loadUsageData();
                }
            });

            overlay.addEventListener('submit', (evt) => {
                const form = evt.target.closest('[data-silas-form="settings"]');
                if (!form) return;
                evt.preventDefault();
                saveAiSettings(form);
            });
        }
        return overlay;
    }

    function mountIntoTab() {
        const tab = document.getElementById('aiAssistantTab');
        if (!tab) return false;
        if (state.mounted && tab.querySelector('#silasV2Root')) {
            return true;
        }

        tab.innerHTML = '<div id="silasV2Root" class="silas-root"></div>';
        const root = tab.querySelector('#silasV2Root');

        root.addEventListener('click', (evt) => {
            const voiceToggleBtn = evt.target.closest('[data-silas-voice-toggle]');
            if (voiceToggleBtn) {
                evt.preventDefault();
                toggleVoiceRecognition();
                return;
            }

            const ttsToggleBtn = evt.target.closest('[data-silas-tts-toggle]');
            if (ttsToggleBtn) {
                evt.preventDefault();
                toggleReadAloud();
                return;
            }

            const speakReplyBtn = evt.target.closest('[data-silas-speak-reply]');
            if (speakReplyBtn) {
                evt.preventDefault();
                const idx = Number(speakReplyBtn.getAttribute('data-silas-speak-reply'));
                if (Number.isInteger(idx) && state.messages[idx] && state.messages[idx].sender === 'ai') {
                    speakText(state.messages[idx].text, idx);
                }
                return;
            }

            const modelBtn = evt.target.closest('[data-silas-model]');
            if (modelBtn) {
                evt.preventDefault();
                const modelId = modelBtn.getAttribute('data-silas-model') || '';
                if (modelId) {
                    selectModel(modelId);
                }
                return;
            }

            const promptBtn = evt.target.closest('[data-silas-prompt]');
            if (promptBtn) {
                evt.preventDefault();
                const promptText = promptBtn.getAttribute('data-silas-prompt') || '';
                if (promptText) {
                    sendMessage(promptText);
                }
                return;
            }

            const actionEl = evt.target.closest('[data-silas-action]');
            if (!actionEl) return;
            const action = actionEl.getAttribute('data-silas-action');
            if (action === 'clear-chat') {
                evt.preventDefault();
                clearChat();
            } else if (action === 'open-budget') {
                evt.preventDefault();
                openBudgetModal();
            } else if (action === 'cancel-voice') {
                evt.preventDefault();
                stopVoiceRecognition({ silent: true, rerender: true });
            }
        });

        root.addEventListener('submit', (evt) => {
            const form = evt.target.closest('[data-silas-form="chat"]');
            if (!form) return;
            evt.preventDefault();
            const input = root.querySelector('#aiChatInput');
            if (!input) return;
            const text = input.value.trim();
            if (!text) return;
            input.value = '';
            sendMessage(text);
        });

        state.mounted = true;
        if (state.messages.length === 0) {
            resetMessagesToWelcome();
        }
        renderShell();
        return true;
    }

    function renderHeaderMetaHtml() {
        const st = state.status;
        const isLive = Boolean(st && st.mode === 'gemini');
        const modePillClass = isLive ? 'silas-mode-pill--live' : 'silas-mode-pill--offline';
        const modePillLabel = isLive ? '✨ Live AI' : '⚡ Offline Safe Mode';

        let budgetHtml = '';
        if (st && isAdminLikeClient()) {
            const spend = Number(st.month_spend_usd || 0);
            const cap = Number(st.soft_cap_usd || 8.5);
            const ratio = cap > 0 ? spend / cap : 0;
            const badgeMod = ratio >= 1
                ? ' silas-budget-badge--cap'
                : (ratio >= 0.8 ? ' silas-budget-badge--warn' : '');
            budgetHtml = `<span class="silas-budget-badge${badgeMod}" title="Current month AI spend vs soft cap">${escapeHtml(formatUsd(spend))} / ${escapeHtml(formatUsd(cap))}</span>`;
        }

        const budgetBtnHtml = isSuperAdminClient()
            ? '<button type="button" class="silas-btn" data-silas-action="open-budget">⚙️ Budget</button>'
            : '';

        const ttsSupported = isSpeechSynthesisSupported();
        const ttsActive = ttsSupported && state.ttsEnabled;
        const ttsBtnHtml = ttsSupported
            ? `<button type="button" class="silas-tts-pill${ttsActive ? ' is-active' : ''}" data-silas-tts-toggle="1" aria-pressed="${ttsActive ? 'true' : 'false'}" title="Toggle Read Aloud for Silas replies">${ttsActive ? '🔊 Read Aloud: On' : '🔇 Read Aloud'}</button>`
            : '<button type="button" class="silas-tts-pill" data-silas-tts-toggle="1" hidden disabled aria-hidden="true">🔇 Read Aloud</button>';

        return [
            `<span class="silas-mode-pill ${modePillClass}">${modePillLabel}</span>`,
            ttsBtnHtml,
            budgetHtml,
            budgetBtnHtml,
            '<button type="button" class="silas-btn" data-silas-action="clear-chat">Clear Chat</button>'
        ].join('');
    }

    function renderChipsHtml() {
        const authorized = state.status && Array.isArray(state.status.authorized_tools)
            ? new Set(state.status.authorized_tools)
            : new Set(['get_portal_help_guide']);

        const chips = QUICK_PROMPTS.filter(item => authorized.has(item.tool));
        if (chips.length === 0) return '';

        return chips.map(item => (
            `<button type="button" class="silas-chip" data-silas-prompt="${escapeHtml(item.prompt)}">${escapeHtml(item.label)}</button>`
        )).join('');
    }

    function renderModelSwitcherHtml() {
        const models = getAvailableModels();
        const activeModelId = resolveSelectedModel();
        const pills = models.map(m => {
            const id = String(m.id || '');
            const isActive = id === activeModelId;
            const modCls = id === 'gemini-4-hydrogen' ? 'silas-model-pill--deep' : 'silas-model-pill--fast';
            const activeCls = isActive ? ' is-active' : '';
            const shortLabel = m.shortLabel || (id === 'gemini-4-hydrogen' ? '🧠 Deep' : '⚡ Fast');
            const label = m.label || id;
            const title = m.description || m.badge || label;
            return (
                `<button type="button" class="silas-model-pill ${modCls}${activeCls}" ` +
                `data-silas-model="${escapeHtml(id)}" ` +
                `aria-pressed="${isActive ? 'true' : 'false'}" ` +
                `title="${escapeHtml(title)}">` +
                `${escapeHtml(shortLabel)} &middot; ${escapeHtml(label)}` +
                '</button>'
            );
        }).join('');

        return (
            '<div class="silas-model-bar">' +
            '  <div class="silas-model-switcher" role="group" aria-label="Silas AI model selector">' +
            pills +
            '  </div>' +
            '</div>'
        );
    }

    function renderModelTagHtml(msg) {
        if (!msg || !msg.mode) return '';
        if (msg.mode === 'offline_fallback') {
            return '<span class="silas-model-tag silas-model-tag--offline">⚡ Offline Safe Mode</span>';
        }
        const modelId = String(msg.model || '');
        const match = getAvailableModels().find(m => m && m.id === modelId);
        const isDeep = modelId === 'gemini-4-hydrogen' || Boolean(match && String(match.shortLabel || '').includes('🧠'));
        const icon = isDeep ? '🧠' : '⚡';
        const label = (typeof msg.modelLabel === 'string' && msg.modelLabel.trim())
            ? msg.modelLabel.trim()
            : ((match && match.label) || modelId || '3.5 Flash-Lite');
        const modCls = isDeep ? 'silas-model-tag--deep' : 'silas-model-tag--fast';
        return `<span class="silas-model-tag ${modCls}">${icon} ${escapeHtml(label)}</span>`;
    }

    function renderMessagesHtml() {
        const ttsSupported = isSpeechSynthesisSupported();
        const chunks = state.messages.map((msg, idx) => {
            const isUser = msg.sender === 'user';
            const wrapCls = isUser ? 'silas-msg-wrap--user' : 'silas-msg-wrap--ai';
            const msgCls = isUser ? 'silas-msg--user' : 'silas-msg--ai';
            const bodyHtml = isUser ? escapeHtml(msg.text) : formatSafeMarkdown(msg.text);

            let footerHtml = '';
            if (!isUser) {
                const modelTagHtml = renderModelTagHtml(msg);
                let sourcesHtml = '';
                if (Array.isArray(msg.tools) && msg.tools.length > 0) {
                    const labels = msg.tools.map(t => TOOL_LABELS[t] || t);
                    sourcesHtml = `<span class="silas-sources-badge">🔎 Sources: ${escapeHtml(labels.join(' · '))}</span>`;
                }
                const replayBtnHtml = ttsSupported
                    ? `<button type="button" class="silas-speak-btn" data-silas-speak-reply="${idx}" aria-label="Read reply aloud" title="Read reply aloud">🔊</button>`
                    : '';
                if (modelTagHtml || sourcesHtml || replayBtnHtml) {
                    footerHtml = `<div class="silas-msg-footer">${modelTagHtml}${sourcesHtml}${replayBtnHtml}</div>`;
                }
            }

            return (
                `<div class="silas-msg-wrap ${wrapCls}">` +
                `<div class="silas-msg ${msgCls}">${bodyHtml}</div>` +
                footerHtml +
                '</div>'
            );
        });

        if (state.sending) {
            chunks.push(
                '<div class="silas-msg-wrap silas-msg-wrap--ai">' +
                '<div class="silas-msg silas-msg--ai"><span class="silas-typing">Silas is checking authorized portal data...</span></div>' +
                '</div>'
            );
        }

        return chunks.join('');
    }

    function isOfflineNow() {
        return Boolean(
            (window.navigator && window.navigator.onLine === false) ||
            window.koinoniaAuthStatus === 'offline-readonly'
        );
    }

    function renderShell() {
        const root = document.getElementById('silasV2Root');
        if (!root) return;

        if (isOfflineNow()) {
            cleanupVoiceAndSpeech();
            const guardHtml = (window.FogOfflineCache && typeof window.FogOfflineCache.renderOfflineGuardHtml === 'function')
                ? window.FogOfflineCache.renderOfflineGuardHtml(
                    'Silas AI is paused offline',
                    'Requires an internet connection — reconnect to use this feature.'
                )
                : '<div class="fog-offline-guard-card" role="status"><div class="fog-offline-guard-icon" aria-hidden="true">📡</div><h3 class="fog-offline-guard-title">Silas AI is paused offline</h3><p class="fog-offline-guard-copy">Requires an internet connection — reconnect to use this feature.</p></div>';
            root.innerHTML = [
                '<div class="silas-card">',
                '  <div class="silas-header">',
                '    <div class="silas-title-block">',
                '      <h2 class="silas-title">🤖 Silas AI v2</h2>',
                '      <p class="silas-subtitle">Read-only pastoral operations assistant grounded in your role permissions.</p>',
                '    </div>',
                '  </div>',
                `  ${guardHtml}`,
                '</div>'
            ].join('\n');
            return;
        }

        const existingInput = root.querySelector('#aiChatInput');
        const preservedDraft = state.voiceInterim || (existingInput ? existingInput.value : '');
        const voiceSupported = isVoiceInputSupported();
        const listeningCls = state.voiceListening ? ' is-listening' : '';
        const voiceBtnHtml = voiceSupported
            ? `<button type="button" class="silas-voice-btn${listeningCls}" data-silas-voice-toggle="1" aria-pressed="${state.voiceListening ? 'true' : 'false'}" aria-label="${state.voiceListening ? 'Stop listening' : 'Speak your question'}" title="${state.voiceListening ? 'Tap to stop listening' : 'Tap to speak'}" ${state.sending ? 'disabled' : ''}>${state.voiceListening ? '⏹️' : '🎙️'}</button>`
            : '<button type="button" class="silas-voice-btn" data-silas-voice-toggle="1" hidden disabled aria-hidden="true">🎙️ Voice</button>';

        let voiceBarHtml = '';
        if (state.voiceListening && state.voiceStatus) {
            voiceBarHtml = (
                '<div class="silas-voice-status" role="status" aria-live="polite">' +
                `  <span class="silas-voice-status-text">${escapeHtml(state.voiceStatus)}</span>` +
                '  <button type="button" class="silas-voice-cancel" data-silas-action="cancel-voice">Cancel</button>' +
                '</div>'
            );
        } else if (state.voiceError) {
            voiceBarHtml = (
                '<div class="silas-voice-status silas-voice-status--err" role="status" aria-live="polite">' +
                `  <span class="silas-voice-status-text">${escapeHtml(state.voiceError)}</span>` +
                '</div>'
            );
        }

        root.innerHTML = [
            '<div class="silas-card">',
            '  <div class="silas-header">',
            '    <div class="silas-title-block">',
            '      <h2 class="silas-title">🤖 Silas AI v2</h2>',
            '      <p class="silas-subtitle">Read-only pastoral operations assistant grounded in your role permissions.</p>',
            '    </div>',
            `    <div class="silas-header-actions">${renderHeaderMetaHtml()}</div>`,
            '  </div>',
            `  <div class="silas-chips" id="silasQuickChips">${renderChipsHtml()}</div>`,
            `  <div id="aiChatHistory" class="silas-chat-history">${renderMessagesHtml()}</div>`,
            `  ${renderModelSwitcherHtml()}`,
            voiceBarHtml,
            '  <form class="silas-composer" data-silas-form="chat">',
            `    <input type="text" id="aiChatInput" class="silas-input" maxlength="1200" placeholder="Ask Silas about events, FlameKeep, forms, Equip, or workflows..." autocomplete="off" value="${escapeHtml(preservedDraft)}" ${state.sending ? 'disabled' : ''}>`,
            `    ${voiceBtnHtml}`,
            `    <button type="submit" class="silas-btn silas-btn--primary" ${state.sending ? 'disabled' : ''}>${state.sending ? 'Sending...' : 'Send'}</button>`,
            '  </form>',
            '  <p class="silas-privacy-foot">🔒 Privacy Note: Private Spiritual Journals are end-to-end encrypted (E2EE) and are never accessible to Silas AI or leadership.</p>',
            '</div>'
        ].join('\n');

        const historyBox = root.querySelector('#aiChatHistory');
        if (historyBox) {
            historyBox.scrollTop = historyBox.scrollHeight;
        }
    }

    async function loadStatus() {
        if (isOfflineNow()) {
            renderShell();
            return null;
        }
        try {
            const res = await fetch('/api/ai/status', {
                method: 'GET',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json' }
            });
            if (!res.ok) return null;
            const data = await res.json();
            if (data && data.success) {
                state.status = data;
                const models = getAvailableModels();
                const validIds = new Set(models.map(m => m && m.id).filter(Boolean));
                const stored = readStoredModel();
                if (stored && validIds.has(stored)) {
                    state.selectedModel = stored;
                } else if (state.selectedModel && validIds.has(state.selectedModel)) {
                    // Keep valid in-memory selection
                } else {
                    const defaultId = getDefaultModelId();
                    state.selectedModel = validIds.has(defaultId)
                        ? defaultId
                        : (models[0] && models[0].id ? models[0].id : 'gemini-3.5-flash-lite');
                }
                renderShell();
                return data;
            }
        } catch {
            // Keep existing UI state gracefully on transient network failure
        }
        return null;
    }

    async function sendMessage(rawText) {
        if (state.sending) return;
        const message = String(rawText || '').trim();
        if (!message) return;

        if (!state.mounted) mountIntoTab();
        stopVoiceRecognition({ silent: true, rerender: false });
        cancelSpeech();
        state.voiceError = '';
        if (isOfflineNow()) {
            state.messages.push({
                sender: 'ai',
                text: 'Requires an internet connection — reconnect to use this feature.',
                tools: [],
                mode: 'offline_fallback'
            });
            renderShell();
            return;
        }

        const historyToSend = state.history.slice(-MAX_HISTORY_MESSAGES);
        const selectedModel = resolveSelectedModel();
        state.messages.push({ sender: 'user', text: message, tools: [], mode: '' });
        state.sending = true;
        renderShell();

        try {
            const res = await fetch('/api/ai/chat', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message,
                    history: historyToSend,
                    model: selectedModel
                })
            });
            const data = await res.json().catch(() => ({}));

            if (res.ok && data && data.success) {
                const replyText = typeof data.reply === 'string' ? data.reply : (data.response || '');
                const toolsCalled = Array.isArray(data.tools_called) ? data.tools_called : [];
                const replyIndex = state.messages.length;
                state.messages.push({
                    sender: 'ai',
                    text: replyText,
                    tools: toolsCalled,
                    mode: data.mode || 'offline_fallback',
                    model: data.model || selectedModel,
                    modelLabel: data.model_label || ''
                });
                state.history.push({ role: 'user', text: message });
                state.history.push({ role: 'model', text: replyText });
                if (state.history.length > MAX_HISTORY_MESSAGES) {
                    state.history = state.history.slice(-MAX_HISTORY_MESSAGES);
                }

                if (data.usage && state.status) {
                    state.status.month_spend_usd = data.usage.month_spend_usd;
                    state.status.soft_cap_usd = data.usage.soft_cap_usd;
                    state.status.monthly_budget_usd = data.usage.monthly_budget_usd;
                    state.status.mode = data.mode || state.status.mode;
                }

                if (state.ttsEnabled && isSpeechSynthesisSupported()) {
                    speakText(replyText, replyIndex);
                }
            } else {
                const errText = (data && data.error)
                    ? data.error
                    : 'Unable to reach Silas right now. Please try again.';
                state.messages.push({
                    sender: 'ai',
                    text: errText,
                    tools: [],
                    mode: 'offline_fallback'
                });
            }
        } catch {
            state.messages.push({
                sender: 'ai',
                text: 'Network error: please check your connection and try again.',
                tools: [],
                mode: 'offline_fallback'
            });
        } finally {
            state.sending = false;
            renderShell();
        }
    }

    function clearChat() {
        cleanupVoiceAndSpeech();
        state.voiceError = '';
        resetMessagesToWelcome();
        renderShell();
    }

    // ----------------------------------------------------------------------
    // SUPER ADMIN BUDGET & USAGE MODAL
    // ----------------------------------------------------------------------
    function openBudgetModal() {
        if (!isSuperAdminClient()) return;
        if (isOfflineNow()) {
            if (typeof window.showOfflineNotice === 'function') {
                window.showOfflineNotice('Requires an internet connection — reconnect to use this feature.');
            }
            return;
        }
        state.budgetModalOpen = true;
        state.settingsNotice = '';
        state.settingsError = '';
        const overlay = ensureBudgetModalContainer();
        overlay.classList.add('active');
        renderBudgetModal();
        loadUsageData();
    }

    function closeBudgetModal() {
        state.budgetModalOpen = false;
        const overlay = document.getElementById('silasBudgetModalOverlay');
        if (overlay) overlay.classList.remove('active');
    }

    async function loadUsageData() {
        state.usageLoading = true;
        renderBudgetModal();
        try {
            const res = await fetch('/api/ai/usage', {
                method: 'GET',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json' }
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.success) {
                state.usageData = data;
                state.settingsError = '';
            } else {
                state.settingsError = (data && data.error) || 'Unable to load AI usage metrics.';
            }
        } catch {
            state.settingsError = 'Network error loading AI usage metrics.';
        } finally {
            state.usageLoading = false;
            renderBudgetModal();
        }
    }

    async function saveAiSettings(form) {
        if (state.savingSettings) return;
        const enabledEl = form.querySelector('#silasSettingEnabled');
        const softCapEl = form.querySelector('#silasSettingSoftCap');
        const budgetEl = form.querySelector('#silasSettingMonthlyBudget');

        const payload = {
            enabled: enabledEl ? Boolean(enabledEl.checked) : true,
            soft_cap_usd: softCapEl ? Number(softCapEl.value) : 8.5,
            monthly_budget_usd: budgetEl ? Number(budgetEl.value) : 10.0
        };

        state.savingSettings = true;
        state.settingsNotice = '';
        state.settingsError = '';
        renderBudgetModal();

        try {
            const res = await fetch('/api/ai/settings', {
                method: 'PUT',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data && data.success) {
                state.settingsNotice = 'AI budget settings saved.';
                await Promise.all([loadUsageData(), loadStatus()]);
            } else {
                state.settingsError = (data && data.error) || 'Failed to save AI settings.';
            }
        } catch {
            state.settingsError = 'Network error saving AI settings.';
        } finally {
            state.savingSettings = false;
            renderBudgetModal();
        }
    }

    function renderBudgetModal() {
        const overlay = document.getElementById('silasBudgetModalOverlay');
        if (!overlay) return;

        const u = state.usageData;
        const spend = u ? Number(u.month_spend_usd || 0) : 0;
        const softCap = u ? Number(u.soft_cap_usd || 8.5) : 8.5;
        const budget = u ? Number(u.monthly_budget_usd || 10.0) : 10.0;
        const pct = softCap > 0 ? Math.min(100, Math.round((spend / softCap) * 1000) / 10) : 0;
        const fillClass = pct >= 100
            ? ' silas-progress-fill--cap'
            : (pct >= 80 ? ' silas-progress-fill--warn' : '');

        let bodyHtml = '';
        if (state.usageLoading && !u) {
            bodyHtml = '<div class="silas-section"><p style="margin:0;color:#64748B;">Loading monthly usage ledger...</p></div>';
        } else {
            const byUserHtml = u && Array.isArray(u.by_user) && u.by_user.length > 0
                ? u.by_user.slice(0, 10).map(row => (
                    '<div class="silas-list-row">' +
                    `<strong>${escapeHtml(row.username)}</strong>` +
                    `<span>${escapeHtml(row.queries)} queries (${escapeHtml(row.gemini_queries)} live / ${escapeHtml(row.offline_queries)} offline) · <strong>${escapeHtml(formatUsd(row.estimated_cost_usd))}</strong></span>` +
                    '</div>'
                )).join('')
                : '<p style="margin:0;font-size:0.82rem;color:#64748B;">No AI queries recorded this month yet.</p>';

            const recentHtml = u && Array.isArray(u.recent_logs) && u.recent_logs.length > 0
                ? u.recent_logs.slice(0, 10).map(row => (
                    '<div class="silas-list-row">' +
                    `<span><strong>${escapeHtml(row.username)}</strong> · ${escapeHtml(row.mode)} · ${escapeHtml(row.model || '')} (${escapeHtml(row.status)})</span>` +
                    `<span>${escapeHtml(formatUsd(row.estimated_cost_usd))} · ${escapeHtml(row.created_at)}</span>` +
                    '</div>'
                )).join('')
                : '<p style="margin:0;font-size:0.82rem;color:#64748B;">No recent usage logs yet.</p>';

            bodyHtml = [
                '<div class="silas-section">',
                '  <h4 class="silas-section-title">Current Month Spend Guard</h4>',
                `  <div style="display:flex;justify-content:space-between;font-size:0.84rem;font-weight:700;"><span>${escapeHtml(formatUsd(spend))} spent</span><span>Soft Cap: ${escapeHtml(formatUsd(softCap))} · Budget: ${escapeHtml(formatUsd(budget))}</span></div>`,
                `  <div class="silas-progress-track"><div class="silas-progress-fill${fillClass}" style="width:${pct}%;"></div></div>`,
                `  <div style="font-size:0.76rem;color:#64748B;">Model: <strong>${escapeHtml(u ? u.model : 'gemini-3.5-flash-lite')}</strong> · API Key: <strong>${u && u.configured ? 'Configured' : 'Not Set (Offline Safe Mode)'}</strong></div>`,
                '</div>',
                '<div class="silas-kpi-grid">',
                `  <div class="silas-kpi-box"><div class="silas-kpi-label">Live Gemini</div><div class="silas-kpi-value">${escapeHtml(u ? u.gemini_queries : 0)}</div></div>`,
                `  <div class="silas-kpi-box"><div class="silas-kpi-label">Offline Safe</div><div class="silas-kpi-value">${escapeHtml(u ? u.offline_queries : 0)}</div></div>`,
                `  <div class="silas-kpi-box"><div class="silas-kpi-label">Prompt Tokens</div><div class="silas-kpi-value">${escapeHtml(u ? u.total_prompt_tokens : 0)}</div></div>`,
                `  <div class="silas-kpi-box"><div class="silas-kpi-label">Output Tokens</div><div class="silas-kpi-value">${escapeHtml(u ? u.total_output_tokens : 0)}</div></div>`,
                '</div>',
                '<div class="silas-section">',
                '  <h4 class="silas-section-title">Budget Controls (Super Admin)</h4>',
                '  <form data-silas-form="settings">',
                '    <label class="silas-toggle-row">',
                '      <span>Enable Live Gemini AI (falls back offline when off)</span>',
                `      <input type="checkbox" id="silasSettingEnabled" ${!u || u.enabled ? 'checked' : ''}>`,
                '    </label>',
                '    <div class="silas-settings-grid">',
                '      <div class="silas-field">',
                '        <label for="silasSettingSoftCap">Soft Cap (USD)</label>',
                `        <input type="number" id="silasSettingSoftCap" min="0.50" max="100" step="0.25" value="${escapeHtml(softCap.toFixed(2))}" required>`,
                '      </div>',
                '      <div class="silas-field">',
                '        <label for="silasSettingMonthlyBudget">Monthly Budget (USD)</label>',
                `        <input type="number" id="silasSettingMonthlyBudget" min="1" max="100" step="0.50" value="${escapeHtml(budget.toFixed(2))}" required>`,
                '      </div>',
                '    </div>',
                '    <div style="display:flex;gap:8px;flex-wrap:wrap;">',
                `      <button type="submit" class="silas-btn silas-btn--primary" ${state.savingSettings ? 'disabled' : ''}>${state.savingSettings ? 'Saving...' : 'Save Budget Settings'}</button>`,
                '      <button type="button" class="silas-btn" data-silas-action="refresh-usage">Refresh Usage</button>',
                '    </div>',
                state.settingsNotice ? `<div class="silas-status-note silas-status-note--ok">${escapeHtml(state.settingsNotice)}</div>` : '',
                state.settingsError ? `<div class="silas-status-note silas-status-note--err">${escapeHtml(state.settingsError)}</div>` : '',
                '  </form>',
                '</div>',
                '<div class="silas-section">',
                '  <h4 class="silas-section-title">Top Users This Month</h4>',
                `  <div class="silas-list">${byUserHtml}</div>`,
                '</div>',
                '<div class="silas-section">',
                '  <h4 class="silas-section-title">Recent Queries (Latest 10)</h4>',
                `  <div class="silas-list">${recentHtml}</div>`,
                '</div>'
            ].join('\n');
        }

        overlay.innerHTML = [
            '<div class="silas-modal-dialog">',
            '  <div class="silas-modal-header">',
            '    <h3 class="silas-modal-title">⚙️ Silas AI Budget & Usage</h3>',
            '    <button type="button" class="silas-btn" data-silas-action="close-budget">Close</button>',
            '  </div>',
            `  <div class="silas-modal-body">${bodyHtml}</div>`,
            '</div>'
        ].join('\n');
    }

    // ----------------------------------------------------------------------
    // TAB HOOK & LEGACY BRIDGE
    // ----------------------------------------------------------------------
    function onTabOpened() {
        mountIntoTab();
        loadStatus();
    }

    function wrapSwitchTab() {
        if (typeof window.switchTab === 'function' && !window.switchTab._silasV2Wrapped) {
            const orig = window.switchTab;
            const wrapped = function (tabId) {
                if (tabId !== 'aiAssistantTab') {
                    cleanupVoiceAndSpeech();
                }
                const res = orig.apply(this, arguments);
                if (tabId === 'aiAssistantTab') {
                    onTabOpened();
                }
                return res;
            };
            wrapped._silasV2Wrapped = true;
            window.switchTab = wrapped;
        }
    }

    function wrapLogout() {
        if (typeof window.logout === 'function' && !window.logout._silasV2Wrapped) {
            const origLogout = window.logout;
            const wrappedLogout = function () {
                cleanupVoiceAndSpeech();
                return origLogout.apply(this, arguments);
            };
            wrappedLogout._silasV2Wrapped = true;
            window.logout = wrappedLogout;
        }
    }

    function bindVoiceLifecycleCleanup() {
        if (lifecycleBound) return;
        lifecycleBound = true;
        window.addEventListener('pagehide', cleanupVoiceAndSpeech);
        window.addEventListener('beforeunload', cleanupVoiceAndSpeech);
        window.addEventListener('offline', cleanupVoiceAndSpeech);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                cleanupVoiceAndSpeech();
            }
        });
    }

    function bridgeLegacyAssistant() {
        if (window.V7AIAssistant && typeof window.V7AIAssistant === 'object') {
            window.V7AIAssistant.sendMessage = function (evt) {
                if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
                const input = document.getElementById('aiChatInput');
                if (input && input.value.trim()) {
                    const text = input.value.trim();
                    input.value = '';
                    return sendMessage(text);
                }
            };
            window.V7AIAssistant.setPrompt = function (text) {
                const input = document.getElementById('aiChatInput');
                if (input) input.value = String(text || '');
            };
        }
    }

    function init() {
        state.ttsEnabled = isSpeechSynthesisSupported() && readStoredTts();
        bindVoiceLifecycleCleanup();
        mountIntoTab();
        wrapSwitchTab();
        wrapLogout();
        bridgeLegacyAssistant();
        Promise.resolve(window.authReady).catch(() => null).then(() => {
            mountIntoTab();
            wrapSwitchTab();
            wrapLogout();
            bridgeLegacyAssistant();
            const tab = document.getElementById('aiAssistantTab');
            if (tab && tab.classList.contains('active')) {
                loadStatus();
            }
        });
        window.addEventListener('load', () => {
            mountIntoTab();
            wrapSwitchTab();
            wrapLogout();
            bridgeLegacyAssistant();
        });
    }

    window.SilasAiV2 = {
        init,
        mountIntoTab,
        onTabOpened,
        loadStatus,
        selectModel,
        sendMessage,
        clearChat,
        openBudgetModal,
        closeBudgetModal,
        escapeHtml,
        formatSafeMarkdown,
        isVoiceInputSupported,
        isSpeechSynthesisSupported,
        stripMarkdownForSpeech,
        startVoiceRecognition,
        stopVoiceRecognition,
        toggleVoiceRecognition,
        toggleReadAloud,
        isReadAloudEnabled,
        speakText,
        cancelSpeech,
        cleanupVoiceAndSpeech
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})(window, document);
