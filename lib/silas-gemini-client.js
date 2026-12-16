'use strict';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TIMEOUT_MS = 15000;
const MAX_TOOL_ROUNDS = 3;
const MAX_HISTORY_MESSAGES = 6;
const MAX_MESSAGE_CHARS = 1200;

const MODEL_PRICING_PER_1M = Object.freeze({
    'gemini-3.5-flash-lite': Object.freeze({ input: 0.30, output: 2.50 }),
    'gemini-4-hydrogen': Object.freeze({ input: 1.50, output: 7.50 })
});

const SILAS_MODEL_CATALOG = Object.freeze([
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

const ALLOWED_SILAS_MODELS = Object.freeze(SILAS_MODEL_CATALOG.map(m => m.id));

const FALLBACK_PRICING_PER_1M = Object.freeze({ input: 1.50, output: 7.50 });

const SILAS_SYSTEM_INSTRUCTION = [
    'You are Silas, a warm, concise, pastoral-operations AI assistant for Fire of God (FOG) Ministries leaders.',
    'STRICT GROUNDING RULES:',
    '1. Ground EVERY number, percentage, event stat, form count, training tally, schedule item, and member list strictly in the outputs of the provided read-only tools. NEVER invent, guess, or extrapolate counts, names, dates, or stats.',
    '2. If a user asks about a portal data domain whose tool is NOT available in your tool list (or a tool returns allowed:false / Forbidden), explain warmly and clearly that their current portal role does not have access to that section.',
    '3. If a user asks about Private Spiritual Journals, remind them clearly that Private Spiritual Journals are strictly end-to-end encrypted (E2EE) on the member\'s device and are completely inaccessible to Silas AI, pastors, and administrators.',
    '4. Never expose raw HTML tags or scripts in your reply. Use clean plain text with optional **bold** labels and simple bullet points.'
].join('\n');

function estimateCostUsd(model, promptTokens, outputTokens) {
    const normalized = typeof model === 'string' ? model.trim().toLowerCase() : '';
    const pricing = MODEL_PRICING_PER_1M[normalized] || FALLBACK_PRICING_PER_1M;
    const inputCount = Math.max(0, Number(promptTokens) || 0);
    const outputCount = Math.max(0, Number(outputTokens) || 0);
    const cost = (inputCount / 1_000_000) * pricing.input + (outputCount / 1_000_000) * pricing.output;
    return Math.round(cost * 1e8) / 1e8;
}

function redactSecret(message, secret) {
    const text = String(message || 'Gemini API request failed');
    if (!secret || typeof secret !== 'string' || !secret.trim()) return text;
    return text.split(secret.trim()).join('[REDACTED]');
}

function buildBoundedContents(history, userMessage) {
    const contents = [];
    const safeHistory = Array.isArray(history) ? history.slice(-MAX_HISTORY_MESSAGES) : [];

    for (const item of safeHistory) {
        if (!item || typeof item !== 'object') continue;
        const rawText = typeof item.text === 'string'
            ? item.text
            : (typeof item.content === 'string' ? item.content : '');
        const trimmed = rawText.trim().slice(0, MAX_MESSAGE_CHARS);
        if (!trimmed) continue;

        const rawRole = typeof item.role === 'string' ? item.role.trim().toLowerCase() : '';
        const role = (rawRole === 'model' || rawRole === 'assistant' || rawRole === 'ai') ? 'model' : 'user';
        contents.push({
            role,
            parts: [{ text: trimmed }]
        });
    }

    const currentText = String(userMessage || '').trim().slice(0, MAX_MESSAGE_CHARS);
    contents.push({
        role: 'user',
        parts: [{ text: currentText }]
    });

    return contents;
}

function extractCandidateContent(payload) {
    const candidates = payload && Array.isArray(payload.candidates) ? payload.candidates : [];
    const first = candidates[0];
    if (!first || !first.content || typeof first.content !== 'object' || !Array.isArray(first.content.parts)) {
        return null;
    }
    return first.content;
}

function extractTextFromParts(parts) {
    const nonThought = parts
        .filter(p => p && !p.thought && typeof p.text === 'string' && p.text.trim())
        .map(p => p.text)
        .join('\n')
        .trim();
    if (nonThought) return nonThought;
    return parts
        .filter(p => p && typeof p.text === 'string' && p.text.trim())
        .map(p => p.text)
        .join('\n')
        .trim();
}

function createTimeoutSignal(timeoutMs) {
    const ms = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0
        ? Math.floor(Number(timeoutMs))
        : DEFAULT_TIMEOUT_MS;
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
        return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    if (typeof timer.unref === 'function') timer.unref();
    return {
        signal: controller.signal,
        cleanup: () => clearTimeout(timer)
    };
}

/**
 * Runs a bounded multi-round Gemini generateContent function-calling turn.
 * Never puts apiKey into URLs, thrown errors, or returned payloads.
 */
async function runSilasGeminiTurn({
    apiKey,
    model,
    userMessage,
    history = [],
    toolDeclarations = [],
    executeTool,
    fetchFn,
    timeoutMs = DEFAULT_TIMEOUT_MS
}) {
    const trimmedKey = typeof apiKey === 'string' ? apiKey.trim() : '';
    if (!trimmedKey) {
        throw new Error('Gemini API key is not configured.');
    }

    const resolvedModel = (typeof model === 'string' && model.trim())
        ? model.trim()
        : DEFAULT_GEMINI_MODEL;

    const transport = typeof fetchFn === 'function'
        ? fetchFn
        : (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null);
    if (!transport) {
        throw new Error('Fetch API is unavailable in this Node runtime.');
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(resolvedModel)}:generateContent`;
    const contents = buildBoundedContents(history, userMessage);
    const declarations = Array.isArray(toolDeclarations) ? toolDeclarations : [];
    const toolsCalled = [];
    const toolsCalledSet = new Set();

    let totalPromptTokens = 0;
    let totalOutputTokens = 0;
    let finalReply = '';

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
        const allowToolsThisRound = declarations.length > 0 && round < MAX_TOOL_ROUNDS;
        const generationConfig = {
            temperature: 0.2,
            maxOutputTokens: 1024
        };
        if (resolvedModel === 'gemini-4-hydrogen') {
            generationConfig.thinkingConfig = { thinkingLevel: 'low' };
        }
        const requestBody = {
            systemInstruction: {
                parts: [{ text: SILAS_SYSTEM_INSTRUCTION }]
            },
            contents,
            generationConfig
        };

        if (allowToolsThisRound) {
            requestBody.tools = [{ functionDeclarations: declarations }];
        }

        const { signal, cleanup } = createTimeoutSignal(timeoutMs);
        let response;
        try {
            response = await transport(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': trimmedKey
                },
                body: JSON.stringify(requestBody),
                signal
            });
        } catch (err) {
            cleanup();
            const safeMsg = redactSecret(err && err.message ? err.message : 'Network error calling Gemini API', trimmedKey);
            throw new Error(`Gemini request failed: ${safeMsg}`);
        }
        cleanup();

        if (!response || !response.ok) {
            const statusCode = response && typeof response.status === 'number' ? response.status : 0;
            throw new Error(`Gemini API responded with HTTP ${statusCode || 'error'}`);
        }

        let data;
        try {
            data = await response.json();
        } catch {
            throw new Error('Gemini API returned invalid JSON');
        }

        const usage = data && data.usageMetadata && typeof data.usageMetadata === 'object'
            ? data.usageMetadata
            : {};
        totalPromptTokens += Math.max(0, Number(usage.promptTokenCount) || 0);
        totalOutputTokens += Math.max(0, Number(usage.candidatesTokenCount) || 0);

        const candidateContent = extractCandidateContent(data);
        const parts = candidateContent ? candidateContent.parts : [];
        const functionCalls = parts
            .filter(p => p && p.functionCall && typeof p.functionCall.name === 'string')
            .map(p => p.functionCall);

        if (functionCalls.length === 0 || round >= MAX_TOOL_ROUNDS) {
            finalReply = extractTextFromParts(parts);
            break;
        }

        // Append exact returned candidate.content (preserving all parts, including thoughtSignature)
        contents.push(
            candidateContent && candidateContent.role
                ? candidateContent
                : { ...(candidateContent || {}), role: 'model', parts }
        );

        // Execute each requested tool through the server-side RBAC executor
        const functionResponseParts = [];
        for (const fc of functionCalls) {
            const toolName = String(fc.name || '').trim();
            const toolArgs = fc.args && typeof fc.args === 'object' ? fc.args : {};
            let toolResult;
            try {
                toolResult = typeof executeTool === 'function'
                    ? await executeTool(toolName, toolArgs)
                    : { allowed: false, error: 'Tool executor unavailable' };
            } catch {
                toolResult = { allowed: false, error: 'Tool execution failed' };
            }

            if (toolName && !toolsCalledSet.has(toolName)) {
                toolsCalledSet.add(toolName);
                toolsCalled.push(toolName);
            }

            functionResponseParts.push({
                functionResponse: {
                    name: toolName,
                    response: { result: toolResult }
                }
            });
        }

        contents.push({
            role: 'user',
            parts: functionResponseParts
        });
    }

    if (!finalReply) {
        finalReply = 'I checked the authorized portal records but could not compose a response right now. Please try rephrasing your question.';
    }

    return {
        reply: redactSecret(finalReply, trimmedKey),
        model: resolvedModel,
        promptTokens: totalPromptTokens,
        outputTokens: totalOutputTokens,
        estimatedCostUsd: estimateCostUsd(resolvedModel, totalPromptTokens, totalOutputTokens),
        toolsCalled
    };
}

module.exports = {
    DEFAULT_GEMINI_MODEL,
    SILAS_MODEL_CATALOG,
    ALLOWED_SILAS_MODELS,
    MODEL_PRICING_PER_1M,
    FALLBACK_PRICING_PER_1M,
    SILAS_SYSTEM_INSTRUCTION,
    estimateCostUsd,
    runSilasGeminiTurn
};
