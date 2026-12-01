'use strict';

const CRLF = '\r\n';
const MAX_LINE_OCTETS = 75;

function pad2(n) {
    return String(n).padStart(2, '0');
}

function escapeIcsText(value) {
    if (value === undefined || value === null) return '';
    return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/\r\n|\r|\n/g, '\\n')
        .replace(/;/g, '\\;')
        .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
    if (Buffer.byteLength(line, 'utf8') <= MAX_LINE_OCTETS) {
        return line;
    }

    const segments = [];
    let current = '';
    let currentBytes = 0;
    let maxBytes = MAX_LINE_OCTETS;

    for (const ch of line) {
        const chBytes = Buffer.byteLength(ch, 'utf8');
        if (currentBytes + chBytes > maxBytes && current.length > 0) {
            segments.push(current);
            current = ch;
            currentBytes = chBytes;
            // Continuation lines start with a leading space (1 octet).
            maxBytes = MAX_LINE_OCTETS - 1;
        } else {
            current += ch;
            currentBytes += chBytes;
        }
    }

    if (current.length > 0) {
        segments.push(current);
    }

    return segments.join(`${CRLF} `);
}

function formatUtcStamp(date = new Date()) {
    return (
        `${date.getUTCFullYear()}` +
        `${pad2(date.getUTCMonth() + 1)}` +
        `${pad2(date.getUTCDate())}T` +
        `${pad2(date.getUTCHours())}` +
        `${pad2(date.getUTCMinutes())}` +
        `${pad2(date.getUTCSeconds())}Z`
    );
}

function formatLocalDateTime(dateTimeStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(dateTimeStr || '').trim());
    if (!match) return null;
    const sec = match[6] || '00';
    return `${match[1]}${match[2]}${match[3]}T${match[4]}${match[5]}${sec}`;
}

function formatDateCompact(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || '').trim());
    if (!match) return null;
    return `${match[1]}${match[2]}${match[3]}`;
}

function addOneDayCompact(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateStr || '').trim());
    if (!match) return null;
    const next = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1));
    return `${next.getUTCFullYear()}${pad2(next.getUTCMonth() + 1)}${pad2(next.getUTCDate())}`;
}

function buildVEventLines(event, dtStamp) {
    const lines = ['BEGIN:VEVENT'];
    lines.push(`UID:${escapeIcsText(event.uid)}`);
    lines.push(`DTSTAMP:${dtStamp}`);

    if (event.allDay) {
        const startCompact = formatDateCompact(event.startAt);
        const endExclusive = addOneDayCompact(event.endAt || event.startAt);
        if (!startCompact || !endExclusive) return [];
        lines.push(`DTSTART;VALUE=DATE:${startCompact}`);
        lines.push(`DTEND;VALUE=DATE:${endExclusive}`);
    } else {
        const startLocal = formatLocalDateTime(event.startAt);
        const endLocal = formatLocalDateTime(event.endAt || event.startAt);
        if (!startLocal || !endLocal) return [];
        lines.push(`DTSTART;TZID=Asia/Manila:${startLocal}`);
        lines.push(`DTEND;TZID=Asia/Manila:${endLocal}`);
    }

    lines.push(`SUMMARY:${escapeIcsText(event.summary || 'FOG Ministries Event')}`);

    if (event.location) {
        lines.push(`LOCATION:${escapeIcsText(event.location)}`);
    }
    if (event.description) {
        lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
    }
    if (event.status) {
        lines.push(`STATUS:${event.status}`);
    }
    if (event.category) {
        lines.push(`CATEGORIES:${escapeIcsText(event.category)}`);
    }

    lines.push('END:VEVENT');
    return lines;
}

function buildIcsCalendar({
    calName = 'FOG Ministries Portal',
    prodId = '-//Fire of God Ministries//Community Portal//EN',
    timezone = 'Asia/Manila',
    events = [],
    now = new Date()
} = {}) {
    const dtStamp = formatUtcStamp(now);
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        `PRODID:${prodId}`,
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        `X-WR-CALNAME:${escapeIcsText(calName)}`,
        `X-WR-TIMEZONE:${timezone}`,
        'BEGIN:VTIMEZONE',
        `TZID:${timezone}`,
        'BEGIN:STANDARD',
        'DTSTART:19700101T000000',
        'TZOFFSETFROM:+0800',
        'TZOFFSETTO:+0800',
        'TZNAME:PHT',
        'END:STANDARD',
        'END:VTIMEZONE'
    ];

    for (const event of events) {
        const eventLines = buildVEventLines(event, dtStamp);
        for (const l of eventLines) {
            lines.push(l);
        }
    }

    lines.push('END:VCALENDAR');
    return lines.map(foldIcsLine).join(CRLF) + CRLF;
}

module.exports = Object.freeze({
    escapeIcsText,
    foldIcsLine,
    buildIcsCalendar
});
