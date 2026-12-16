'use strict';

const fs = require('fs');
const path = require('path');

const ENV_KEY_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function parseEnvValue(rawValue) {
    const cleanedRaw = String(rawValue || '').replace(/\r$/, '');
    let value = cleanedRaw.trim();
    if (!value) {
        return '';
    }

    const firstChar = value[0];
    if (firstChar === '"' || firstChar === "'") {
        if (value.length >= 2 && value[value.length - 1] === firstChar) {
            return value.slice(1, -1).replace(/\r$/, '');
        }
        const closingIndex = value.indexOf(firstChar, 1);
        if (closingIndex !== -1) {
            const trailing = value.slice(closingIndex + 1).trim();
            if (!trailing || trailing.startsWith('#')) {
                return value.slice(1, closingIndex).replace(/\r$/, '');
            }
        }
        return value;
    }

    const inlineCommentMatch = /\s+#/.exec(cleanedRaw);
    if (inlineCommentMatch) {
        value = cleanedRaw.slice(0, inlineCommentMatch.index).trim();
    }
    return value;
}

function loadDotEnv(envFilePath) {
    if (process.env.FOG_DISABLE_DOTENV === '1') {
        return { loaded: false, count: 0 };
    }

    const targetPath = envFilePath || path.join(__dirname, '..', '.env');
    if (!fs.existsSync(targetPath)) {
        return { loaded: false, count: 0 };
    }

    let rawContent;
    try {
        const stat = fs.statSync(targetPath);
        if (!stat.isFile()) {
            return { loaded: false, count: 0 };
        }
        rawContent = fs.readFileSync(targetPath, 'utf8');
    } catch (_err) {
        return { loaded: false, count: 0 };
    }

    const normalized = rawContent.replace(/^\uFEFF/, '');
    const lines = normalized.split(/\r?\n/);
    let loadedCount = 0;

    for (const rawLine of lines) {
        const trimmedLine = rawLine.replace(/\r$/, '').trim();
        if (!trimmedLine || trimmedLine.startsWith('#')) {
            continue;
        }

        const line = trimmedLine.replace(/^export\s+/, '');
        const eqIndex = line.indexOf('=');
        if (eqIndex <= 0) {
            continue;
        }

        const key = line.slice(0, eqIndex).trim();
        if (!ENV_KEY_PATTERN.test(key)) {
            continue;
        }

        const value = parseEnvValue(line.slice(eqIndex + 1));

        if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
            process.env[key] = value;
            loadedCount += 1;
        }
    }

    return { loaded: true, count: loadedCount };
}

module.exports = {
    loadDotEnv
};
