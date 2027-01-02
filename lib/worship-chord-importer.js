'use strict';

const CHORD_TOKEN_RE = /^[A-G](#|b)?(maj|min|m|dim|aug|sus|add|M)?[0-9]*(sus[24]|add[0-9]+|maj[0-9]+|dim[0-9]*|aug|[#b][59]|no[35])?(\/[A-G](#|b)?)?$/;
const SECTION_WORDS_RE = /^(?:\[)?(intro|verse|pre-?chorus|chorus|bridge|outro|interlude|instrumental|tag|ending|refrain|coda|turnaround|vamp|solo|rap|hook|ad-?lib|pre|post-?chorus)(?:\s+[0-9a-zA-Z#]+){0,3}(?:\])?[:\-]?$/i;

const NAMED_HTML_ENTITIES = Object.freeze({
    nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', hairsp: ' ',
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    lsquo: '\u2018', rsquo: '\u2019', sbquo: '\u2018', prime: "'",
    ldquo: '\u201C', rdquo: '\u201D', bdquo: '\u201C', laquo: '\u201C', raquo: '\u201D',
    ndash: '-', mdash: '-', minus: '-', hyphen: '-', dash: '-',
    hellip: '...', mldr: '...',
    colon: ':', semi: ';', excl: '!', quest: '?', comma: ',', period: '.',
    sol: '/', bsol: '\\', lpar: '(', rpar: ')', lsqb: '[', rsqb: ']',
    lcub: '{', rcub: '}', num: '#', ast: '*', plus: '+', equals: '=',
    percnt: '%', commat: '@', lowbar: '_', verbar: '|',
    deg: 'deg', times: 'x', middot: ' ', bull: '-', sharp: '#', flat: 'b'
});

function decodeHtmlEntitiesOnce(str) {
    return String(str)
        .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, (full, name) => {
            const hit = NAMED_HTML_ENTITIES[name] || NAMED_HTML_ENTITIES[name.toLowerCase()];
            return hit !== undefined ? hit : full;
        })
        .replace(/&#x([0-9a-fA-F]+);/g, (full, hex) => {
            const cp = parseInt(hex, 16);
            if (!Number.isFinite(cp) || cp < 0 || cp > 0x10FFFF) return '';
            if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) return '';
            try { return String.fromCodePoint(cp); } catch (_) { return full; }
        })
        .replace(/&#([0-9]+);/g, (full, dec) => {
            const cp = parseInt(dec, 10);
            if (!Number.isFinite(cp) || cp < 0 || cp > 0x10FFFF) return '';
            if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) return '';
            try { return String.fromCodePoint(cp); } catch (_) { return full; }
        });
}

function decodeHtmlEntities(str) {
    if (!str) return '';
    let out = String(str);
    for (let pass = 0; pass < 2; pass++) {
        const next = decodeHtmlEntitiesOnce(out);
        if (next === out) break;
        out = next;
    }
    return out;
}

function cleanWorshipText(str) {
    if (str == null || str === '') return '';
    let out = decodeHtmlEntities(String(str));
    out = out
        .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC]/g, "'")
        .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
        .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
        .replace(/\u2026/g, '...')
        .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
        .replace(/[\u200B\u200C\u200D\uFEFF\u00AD]/g, '')
        .replace(/\u266F/g, '#')
        .replace(/\u266D/g, 'b')
        .replace(/\u00D7/g, 'x');
    return out;
}

function cleanChordToken(raw) {
    return String(raw || '').replace(/^[\(\[\|\*]+|[\)\]\|\*,;:\.]+$/g, '').trim();
}

function isRealChord(raw) {
    const t = cleanChordToken(raw);
    if (!t || t.length > 14) return false;
    return CHORD_TOKEN_RE.test(t);
}

function isChordLine(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return false;
    if (trimmed.length > 140) return false;
    if (SECTION_WORDS_RE.test(trimmed)) return false;

    const tokens = trimmed.split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;

    let chordCount = 0;
    let nonSeparatorCount = 0;
    let strongChordCount = 0;

    for (const tok of tokens) {
        if (/^(\||\/|-|--|x\d+|\d+x|\(\d+x\)|N\.?C\.?|,|\.+)$/i.test(tok)) continue;
        nonSeparatorCount++;
        const cleaned = cleanChordToken(tok);
        if (CHORD_TOKEN_RE.test(cleaned)) {
            chordCount++;
            // Distinguish real chord lines from English sentences containing "A" or "Am"
            if (cleaned !== 'A' && cleaned !== 'Am') strongChordCount++;
        }
    }

    if (nonSeparatorCount === 0 || chordCount === 0) return false;
    const ratio = chordCount / nonSeparatorCount;

    if (nonSeparatorCount === 1) {
        // Single token line: accept A/Am only if preceded by indentation or standalone uppercase chord
        return ratio === 1 && (strongChordCount > 0 || tokens[0] === 'A' || tokens[0] === 'Am');
    }
    if (strongChordCount === 0 && ratio < 1) return false;
    return ratio >= 0.75;
}

function mergeChordAndLyricLines(chordLine, lyricLine) {
    const matches = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(chordLine)) !== null) {
        const raw = m[0];
        if (isRealChord(raw)) {
            matches.push({ chord: cleanChordToken(raw), index: m.index });
        }
    }
    if (matches.length === 0) return lyricLine;

    let result = lyricLine;
    // Insert from right to left so earlier column indices stay accurate
    for (let i = matches.length - 1; i >= 0; i--) {
        const { chord, index } = matches[i];
        const tag = `[${chord}]`;
        if (index <= result.length) {
            result = result.slice(0, index) + tag + result.slice(index);
        } else {
            const pad = ' '.repeat(Math.min(12, index - result.length));
            result = result + pad + tag;
        }
    }
    return result.trimEnd();
}

function wrapStandaloneChordLine(chordLine) {
    return chordLine.replace(/\S+/g, (tok) => {
        if (isRealChord(tok)) return `[${cleanChordToken(tok)}]`;
        return tok;
    }).trim();
}

function convertTextToChordPro(rawInput) {
    let text = cleanWorshipText(rawInput || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

    // Clean Ultimate Guitar tags
    text = text.replace(/\[\/?tab\]/gi, '');

    // Check if [ch]...[/ch] is inline with lyrics or on chord-only lines
    const hasUgCh = /\[ch\]/i.test(text);
    if (hasUgCh) {
        text = text.split('\n').map((line) => {
            if (!/\[ch\]/i.test(line)) return line;
            const stripped = line.replace(/\[ch\](.*?)\[\/ch\]/gi, '$1');
            if (isChordLine(stripped)) return stripped;
            return line.replace(/\[ch\](.*?)\[\/ch\]/gi, '[$1]');
        }).join('\n');
    }

    const lines = text.split('\n');
    const out = [];
    const meta = { title: '', artist: '', song_key: '', bpm: '' };
    const foundChords = [];

    // Already inline ChordPro?
    const inlineMatches = text.match(/\[[A-G][#b]?[^\]]{0,10}\][A-Za-z]/g);
    const alreadyChordPro = inlineMatches && inlineMatches.length >= 3;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Extract common header metadata
        const keyMeta = trimmed.match(/^(?:original\s+)?key\s*[:=\-]\s*([A-G][#b]?m?)\b/i);
        if (keyMeta && i < 15) {
            if (!meta.song_key) meta.song_key = keyMeta[1].charAt(0).toUpperCase() + keyMeta[1].slice(1);
            continue;
        }
        const bpmMeta = trimmed.match(/^(?:bpm|tempo)\s*[:=\-]\s*(\d{2,3})\b/i);
        if (bpmMeta && i < 15) {
            if (!meta.bpm) meta.bpm = bpmMeta[1];
            continue;
        }
        const titleMeta = trimmed.match(/^(?:title|song)\s*[:=\-]\s*(.+)$/i);
        if (titleMeta && i < 10) {
            if (!meta.title) meta.title = titleMeta[1].trim();
            continue;
        }
        const artistMeta = trimmed.match(/^(?:artist|by|author)\s*[:=\-]\s*(.+)$/i);
        if (artistMeta && i < 10) {
            if (!meta.artist) meta.artist = artistMeta[1].trim();
            continue;
        }
        if (/^capo\s*[:=\-]\s*\d+/i.test(trimmed) && i < 15) {
            continue;
        }

        if (!trimmed) {
            if (out.length > 0 && out[out.length - 1] !== '') out.push('');
            continue;
        }

        // Preserve existing ChordPro directives
        if (/^\{[^}]+\}$/.test(trimmed)) {
            out.push(trimmed);
            continue;
        }

        // Inline section + chords e.g. "Intro: G D/F# Em7 C"
        const secWithChords = trimmed.match(/^\[?(intro|outro|interlude|instrumental|turnaround|tag|ending|solo)\]?\s*[:\-]\s*(.+)$/i);
        if (secWithChords && isChordLine(secWithChords[2])) {
            out.push(`{comment: ${secWithChords[1]}}`);
            const wrapped = wrapStandaloneChordLine(secWithChords[2]);
            out.push(wrapped);
            continue;
        }

        // Standalone section header e.g. "[Chorus]", "Verse 1:", "BRIDGE"
        if (SECTION_WORDS_RE.test(trimmed)) {
            const label = trimmed.replace(/^\[|\]$/g, '').replace(/[:\-]+$/, '').trim();
            out.push(`{comment: ${label}}`);
            continue;
        }

        if (alreadyChordPro) {
            out.push(line);
            continue;
        }

        if (isChordLine(line)) {
            const nextLine = (i + 1 < lines.length) ? lines[i + 1] : '';
            const nextTrim = nextLine.trim();
            if (nextTrim && !isChordLine(nextLine) && !SECTION_WORDS_RE.test(nextTrim) && !/^\{[^}]+\}$/.test(nextTrim)) {
                out.push(mergeChordAndLyricLines(line, nextLine));
                i++;
            } else {
                out.push(wrapStandaloneChordLine(line));
            }
        } else {
            out.push(line.trimEnd());
        }
    }

    const chordpro = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();

    // Collect chords for key detection & count
    const chordRe = /\[([A-G][#b]?[^\]]{0,10})\]/g;
    let cm;
    while ((cm = chordRe.exec(chordpro)) !== null) {
        if (isRealChord(cm[1])) foundChords.push(cm[1]);
    }

    if (!meta.song_key && foundChords.length > 0) {
        const firstRoot = foundChords[0].match(/^([A-G][#b]?m?)/);
        if (firstRoot) meta.song_key = firstRoot[1];
    }

    return {
        chordpro,
        title: meta.title,
        artist: meta.artist,
        song_key: meta.song_key,
        bpm: meta.bpm,
        chords_found: foundChords.length
    };
}

function isSafeExternalUrl(rawUrl) {
    let u;
    try { u = new URL(String(rawUrl || '').trim()); } catch (_) { return { ok: false, error: 'Invalid URL format.' }; }
    if (!['http:', 'https:'].includes(u.protocol)) {
        return { ok: false, error: 'Only http:// and https:// URLs are supported.' };
    }
    const host = (u.hostname || '').toLowerCase();
    if (
        !host ||
        host === 'localhost' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^127\./.test(host) ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^100\.(6[4-9]|[7-9]\d|1[0-1]\d|12[0-7])\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
        /^0\./.test(host)
    ) {
        return { ok: false, error: 'Local or private network URLs are not allowed.' };
    }
    return { ok: true, url: u.toString() };
}

function extractTitleAndArtistFromHtml(html) {
    let title = '';
    let artist = '';
    const h1m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const raw = cleanWorshipText((h1m ? h1m[1] : (tm ? tm[1] : '')).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (raw) {
        const cleaned = raw
            .replace(/\s*[\|\-\u2013\u2014]\s*(Ultimate[\s-]*Guitar|Worship\s*Chords|Chordie|WorshipTogether|PraiseCharts|Chords|Lyrics|Tabs?).*$/i, '')
            .replace(/\s+chords\s*(&|and)?\s*lyrics.*$/i, '')
            .replace(/\s+chords$/i, '')
            .trim();
        const bySplit = cleaned.split(/\s+by\s+/i);
        if (bySplit.length >= 2) {
            title = bySplit[0].trim();
            artist = bySplit.slice(1).join(' ').trim();
        } else {
            const dashSplit = cleaned.split(/\s+-\s+/);
            if (dashSplit.length === 2) {
                title = dashSplit[0].trim();
                artist = dashSplit[1].trim();
            } else {
                title = cleaned;
            }
        }
    }
    return { title, artist };
}

function extractUltimateGuitar(html) {
    const m = html.match(/class="js-store"[^>]*data-content="([^"]+)"/i);
    if (!m) return null;
    try {
        const json = JSON.parse(decodeHtmlEntities(m[1]));
        const data = json && json.store && json.store.page && json.store.page.data;
        const tab = data && data.tab;
        const content = data && data.tab_view && data.tab_view.wiki_tab && data.tab_view.wiki_tab.content;
        if (!content) return null;
        return {
            title: (tab && tab.song_name) || '',
            artist: (tab && tab.artist_name) || '',
            song_key: (tab && tab.tonality_name) || '',
            bpm: (data && data.tab_view && data.tab_view.meta && data.tab_view.meta.tempo) ? String(data.tab_view.meta.tempo) : '',
            rawText: content
        };
    } catch (_) {
        return null;
    }
}

function htmlToPlainText(fragment) {
    let s = String(fragment || '');
    s = s.replace(/<script[\s\S]*?<\/script>/gi, '');
    s = s.replace(/<style[\s\S]*?<\/style>/gi, '');
    s = s.replace(/<noscript[\s\S]*?<\/noscript>/gi, '');
    // Inline chord spans e.g. <span class="chord">G</span>
    s = s.replace(/<(?:span|sup|b|strong)[^>]*class="[^"]*chord[^"]*"[^>]*>([^<]{1,14})<\/(?:span|sup|b|strong)>/gi, (_, ch) => {
        const c = cleanChordToken(decodeHtmlEntities(ch));
        return isRealChord(c) ? `[${c}]` : ch;
    });
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|blockquote)>/gi, '\n');
    s = s.replace(/<[^>]+>/g, '');
    return cleanWorshipText(s);
}

function extractBestChordBlockFromHtml(html) {
    // 1. Check <pre> blocks first (most chord sites use <pre>)
    const preBlocks = [];
    const preRe = /<pre[^>]*>([\s\S]*?)<\/pre>/gi;
    let pm;
    while ((pm = preRe.exec(html)) !== null) {
        const txt = htmlToPlainText(pm[1]).trim();
        if (txt.length >= 40) preBlocks.push(txt);
    }
    if (preBlocks.length > 0) {
        preBlocks.sort((a, b) => b.length - a.length);
        return preBlocks[0];
    }

    // 2. Try article/main/entry-content container
    const bodyMatch =
        html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
        html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
        html.match(/<div[^>]*class="[^"]*(?:entry-content|post-content|chord|lyrics|song-content|tab-content)[^"]*"[^>]*>([\s\S]*?)<\/div>/i) ||
        html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

    let candidate = bodyMatch ? bodyMatch[1] : html;
    candidate = candidate
        .replace(/<header[\s\S]*?<\/header>/gi, '')
        .replace(/<footer[\s\S]*?<\/footer>/gi, '')
        .replace(/<nav[\s\S]*?<\/nav>/gi, '')
        .replace(/<aside[\s\S]*?<\/aside>/gi, '');

    const plain = htmlToPlainText(candidate);
    // Trim noisy nav lines before first section or chord line
    const lines = plain.split('\n').map((l) => l.replace(/\t/g, '    '));
    let startIdx = -1;
    for (let i = 0; i < lines.length; i++) {
        const t = lines[i].trim();
        if (SECTION_WORDS_RE.test(t) || isChordLine(lines[i])) {
            startIdx = Math.max(0, i - 1);
            break;
        }
    }
    if (startIdx > 0) {
        return lines.slice(startIdx, startIdx + 220).join('\n');
    }
    return lines.slice(0, 220).join('\n');
}

async function importFromUrl(rawUrl) {
    const check = isSafeExternalUrl(rawUrl);
    if (!check.ok) return { ok: false, error: check.error };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let res;
    try {
        res = await fetch(check.url, {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'Accept': 'text/html,text/plain,application/xhtml+xml,*/*;q=0.8',
                'Accept-Language': 'en-US,en;q=0.9'
            }
        });
    } catch (err) {
        clearTimeout(timer);
        return {
            ok: false,
            fallback_paste: true,
            error: `Could not reach that link (${err.name === 'AbortError' ? 'timed out' : err.message}). Copy the chords from the page and use "Smart Paste Chords" instead.`
        };
    }
    clearTimeout(timer);

    if (!res.ok) {
        return {
            ok: false,
            fallback_paste: true,
            error: `That website blocked automatic download (HTTP ${res.status}). Copy the chords & lyrics from the page and paste them into "Smart Paste Chords" — it converts in 1 click!`
        };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawBody = (await res.text()).slice(0, 1500000);

    if (/cloudflare|just a moment|enable javascript and cookies/i.test(rawBody) && rawBody.length < 25000) {
        return {
            ok: false,
            fallback_paste: true,
            error: 'That website has bot protection enabled. Just copy the chords & lyrics from your browser and use "Smart Paste Chords" right below!'
        };
    }

    if (contentType.includes('text/plain') || /\.(txt|cho|chordpro|pro)$/i.test(check.url)) {
        const parsed = convertTextToChordPro(rawBody);
        return { ok: true, source_url: check.url, ...parsed };
    }

    // Try Ultimate Guitar extractor first
    const ug = extractUltimateGuitar(rawBody);
    if (ug && ug.rawText) {
        const parsed = convertTextToChordPro(ug.rawText);
        return {
            ok: true,
            source_url: check.url,
            title: ug.title || parsed.title,
            artist: ug.artist || parsed.artist,
            song_key: ug.song_key || parsed.song_key,
            bpm: ug.bpm || parsed.bpm,
            chordpro: parsed.chordpro,
            chords_found: parsed.chords_found
        };
    }

    // General HTML chord page extractor
    const pageMeta = extractTitleAndArtistFromHtml(rawBody);
    const extractedText = extractBestChordBlockFromHtml(rawBody);
    const parsed = convertTextToChordPro(extractedText);

    if (!parsed.chordpro || parsed.chordpro.length < 20) {
        return {
            ok: false,
            fallback_paste: true,
            error: 'Could not detect a chord chart on that webpage (it may load chords via JavaScript). Copy the chords & lyrics from the page and use "Smart Paste Chords" instead!'
        };
    }

    return {
        ok: true,
        source_url: check.url,
        title: parsed.title || pageMeta.title || '',
        artist: parsed.artist || pageMeta.artist || '',
        song_key: parsed.song_key || '',
        bpm: parsed.bpm || '',
        chordpro: parsed.chordpro,
        chords_found: parsed.chords_found
    };
}

module.exports = {
    convertTextToChordPro,
    importFromUrl,
    decodeHtmlEntities,
    cleanWorshipText
};
