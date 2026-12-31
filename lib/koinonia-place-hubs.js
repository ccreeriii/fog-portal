'use strict';

/**
 * FOG Portal v241 — Real-Life FOG Event Place Hubs Showcase & Video Validation Helper
 * lib/koinonia-place-hubs.js
 *
 * Powers the Real-Life FOG Event Place Hubs (Torchbearer Town, Saturday GiG,
 * Fire Circle, Youth Hangouts, Service Harbor, Outreach Lighthouse, Sports Fest,
 * Alpha Youth Pier & Amphitheater):
 * - Warm newcomer-friendly explainers (never a holiness score, zero unnecessary "3D" labels)
 * - Strict explainer video URL validation (https:// YouTube / Vimeo or local /uploads/ MP4/WebM)
 * - Live upcoming matching Portal events (Asia/Manila >= today, nearest first, max 5, zero PII)
 * - Official event highlights photo gallery sorted strictly latest to oldest (max 24, zero Base64, zero PII)
 */

const { getManilaDateKey } = require('./ember-haven-schema');
const { DEFAULT_PLACE_EVENT_KEYWORDS } = require('./koinonia-schema');

const PLACE_SLUG_ALIASES = Object.freeze({
    'torchbearer-town': 'torchbearer-town',
    'torchbearer_town': 'torchbearer-town',
    'saturday-gig': 'saturday_gig_plaza',
    'saturday-gig-plaza': 'saturday_gig_plaza',
    'gig-plaza': 'saturday_gig_plaza',
    'torchbearers-live-stage': 'saturday_gig_plaza',
    'fire-circle': 'fire_circle_ridge',
    'fire-circle-ridge': 'fire_circle_ridge',
    'summit-trials': 'fire_circle_ridge',
    'youth-hangout': 'youth_hangout_cove',
    'youth-hangout-cove': 'youth_hangout_cove',
    'adventure-values-cove': 'youth_hangout_cove',
    'ministry-harbor': 'ministry_harbor',
    'service-harbor': 'ministry_harbor',
    'builders-bay': 'ministry_harbor',
    'outreach-lighthouse': 'outreach_lighthouse',
    'sports-fest': 'sports-fest-grounds',
    'sports-fest-grounds': 'sports-fest-grounds',
    'alpha-pier': 'alpha_youth_pier',
    'alpha-youth-pier': 'alpha_youth_pier',
    'alpha-amphitheater': 'alpha_youth_day',
    'alpha-youth-day': 'alpha_youth_day',
    'campfire-commons': 'home_sanctuary',
    'home-sanctuary': 'home_sanctuary'
});

const ALPHA_PLACE_SLUGS = Object.freeze(new Set(['alpha_youth_pier', 'alpha_youth_day']));

const PLACE_HUB_EXPLAINERS = Object.freeze({
    'torchbearer-town': Object.freeze({
        title: "Torchbearer's Time",
        headline: "Welcome to Torchbearer's Time — Come as You Are!",
        summary: "Torchbearer's Time is our joyful real-life youth rally and worship night hosted by Torchbearers Youth & Fire of God Ministries. Expect lively music, real friendships, inspiring stories, and warm hospitality from the moment you walk through the door.",
        whoItsFor: 'Students, young adults, first-time visitors, and friends curious about community & faith — zero pressure and totally free to attend!',
        whatToExpect: Object.freeze([
            'Warm welcome team at the entrance so you never feel out of place on your first visit',
            'Joyful live worship, fun icebreakers, and encouraging real-life talks',
            'Unrushed fellowship and snacks afterward where you can meet new friends at your own pace'
        ]),
        firstTimerTip: 'Pre-register ahead of time so our welcoming crew can prepare your quick Check-In QR pass — feel free to bring a friend or sibling!'
    }),
    saturday_gig_plaza: Object.freeze({
        title: 'Saturday GiG (God is Good)',
        headline: 'Our Weekly Saturday Gathering Full of Joy & Friendship',
        summary: 'Saturday GiG is the heartbeat of our week — a lively, welcoming gathering where young people hang out, worship, share laughter, and encourage one another in everyday life.',
        whoItsFor: 'Everyone! Whether it is your very first Saturday or you have been part of FOG for years, there is always a seat saved for you.',
        whatToExpect: Object.freeze([
            'Friendly mixers and upbeat group games to break the ice naturally',
            'Live worship music and practical, relatable faith reflections',
            'Small-group conversations and hangout time with welcoming peers and mentors'
        ]),
        firstTimerTip: 'Just come in comfortable casual clothes — no need to know anyone beforehand, our hospitality crew loves introducing newcomers!'
    }),
    fire_circle_ridge: Object.freeze({
        title: 'Fire Circle Small Groups',
        headline: 'Real Conversations, Lasting Friendships, Zero Pressure',
        summary: 'Fire Circles are close-knit small groups where friends check in on life, listen to one another, pray together, and grow side by side through every season.',
        whoItsFor: 'Youth and young adults looking for genuine friendships and a safe, encouraging circle of peers.',
        whatToExpect: Object.freeze([
            'Honest, judgment-free catch-ups about school, work, and everyday life',
            'Short, practical reflections where you can share as much or as little as you want',
            'Supportive friends who cheer you on both inside and outside gatherings'
        ]),
        firstTimerTip: 'Listening is completely welcome on your first visit — you are never put on the spot.'
    }),
    youth_hangout_cove: Object.freeze({
        title: 'Youth Hangouts & Jam Outs',
        headline: 'Acoustic Nights, Games, Campfires & Good Company',
        summary: 'Youth Hangouts and Jam Outs are laid-back fellowship nights built around live acoustic songs, board games, laughter, and relaxed conversation under warm lights.',
        whoItsFor: 'Anyone who loves music, games, chill evenings, or simply meeting friendly people in a relaxed setting.',
        whatToExpect: Object.freeze([
            'Acoustic sing-alongs, open jam sessions, and cozy table games',
            'Snacks, warm stories, and plenty of room to unwind after a busy week',
            'An easy, low-pressure first event to invite friends along to'
        ]),
        firstTimerTip: 'Bring your favorite snack or instrument if you like, or simply show up and enjoy the music!'
    }),
    ministry_harbor: Object.freeze({
        title: 'Service & Ministries Harbor',
        headline: 'Use Your Gifts & Serve Together (Always Optional!)',
        summary: 'From welcoming guests and running tech to leading worship, hospitality, and creative media, our ministry teams and event crews make every gathering feel like home.',
        whoItsFor: 'Anyone curious about serving behind the scenes or discovering their creative and practical gifts — always optional and zero pressure.',
        whatToExpect: Object.freeze([
            'Hands-on rehearsals, soundchecks, and joyful team prep nights',
            'Mentorship from friendly crew leads — beginners are always welcome to shadow first',
            'Deep teamwork and laughter as we prepare spaces for newcomers'
        ]),
        firstTimerTip: 'You can always observe a rehearsal or shadow a crew team once before deciding if you want to jump in.'
    }),
    outreach_lighthouse: Object.freeze({
        title: 'Outreach & Mission',
        headline: 'Bringing Warmth & Hope to Parishes, Campuses & Communities',
        summary: 'Our outreach and mission gatherings connect young people across parishes, schools, barangays, and partner youth congresses to share joy, kindness, and practical service.',
        whoItsFor: 'Young people excited to meet partner communities, serve neighbors, and experience wider youth gatherings.',
        whatToExpect: Object.freeze([
            'Campus, parish, and community outreach trips alongside friendly teammates',
            'Partner events like regional youth rallies and service projects',
            'Meaningful shared memories serving people beyond our usual venue'
        ]),
        firstTimerTip: 'Outreach trips are organized with clear schedules and buddy groups so first-timers feel safe and supported.'
    }),
    'sports-fest-grounds': Object.freeze({
        title: 'FOG Sports Fest',
        headline: 'Friendly Games, Team Spirit & Active Fellowship',
        summary: 'FOG Sports Fest brings the whole community onto the court for basketball, volleyball, pickleball, badminton, and relay games — celebrating sportsmanship, teamwork, and fun for every skill level.',
        whoItsFor: 'Athletes, casual players, and loud cheerleaders alike — all skill levels and first-time guests are warmly invited!',
        whatToExpect: Object.freeze([
            'Welcoming team matches focused on camaraderie and fair play',
            'Fun sideline activities and hydration stations for players and spectators',
            'High-energy fellowship where everyone leaves with new teammates'
        ]),
        firstTimerTip: 'Wear comfortable sneakers and bring a water bottle — even if you just come to cheer, you are part of the team!'
    }),
    alpha_youth_pier: Object.freeze({
        title: 'Alpha Youth',
        headline: 'Explore Life’s Big Questions Together — Open & Judgment-Free',
        summary: 'Alpha Youth is an interactive series of conversations exploring life, purpose, and Christian faith in a friendly, open environment where every honest question is welcome.',
        whoItsFor: 'Curious minds, first-time explorers, and friends who want honest conversation without lectures or awkwardness.',
        whatToExpect: Object.freeze([
            'Great food, laughs, and a short engaging film episode each session',
            'Open small-group chats where nothing is off-limits',
            'Zero pressure — you never have to say anything unless you want to'
        ]),
        firstTimerTip: 'Try just Session 1 with a friend — you can come for one evening and decide at your own pace!'
    }),
    alpha_youth_day: Object.freeze({
        title: 'Alpha Youth Day',
        headline: 'An Unforgettable Weekend Day of Connection & Reflection',
        summary: 'Alpha Youth Day is the centerpiece hangout of the Alpha Youth journey — a full, refreshing day of food, music, games, and meaningful conversations with your group.',
        whoItsFor: 'Alpha Youth participants and friends ready for a joyful day away from everyday rush.',
        whatToExpect: Object.freeze([
            'Extended fellowship, delicious shared meals, and fun team games',
            'Inspiring sessions exploring hope, peace, and spiritual renewal',
            'Unrushed space to reflect, ask questions, and celebrate together'
        ]),
        firstTimerTip: 'Pre-register early so the team can reserve your meal and welcome kit!'
    })
});

const SAFE_UPLOAD_VIDEO_RE = /^\/uploads\/[A-Za-z0-9/_.-]+\.(?:mp4|webm)$/i;
const SAFE_GALLERY_URL_RE = /^(?:\/uploads\/|\/api\/events\/\d+\/media\/|\/img\/)[A-Za-z0-9/_.%-]+$/i;
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID_RE = /^\d{4,15}$/;

function dbGet(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function dbAll(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows || []);
        });
    });
}

function resolveCanonicalPlaceSlug(rawSlug) {
    const clean = String(rawSlug == null ? '' : rawSlug).trim().toLowerCase();
    if (!clean) return '';
    return PLACE_SLUG_ALIASES[clean] || clean;
}

function validateAndBuildExplainerVideo(rawUrl) {
    if (rawUrl === undefined || rawUrl === null) {
        return {
            ok: true,
            url: '',
            embedUrl: null,
            embedType: 'none',
            provider: 'none',
            hasVideo: false,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }
    if (typeof rawUrl !== 'string') {
        return {
            ok: false,
            code: 'INVALID_VIDEO_URL',
            error: 'Video link must be a valid https:// YouTube, Vimeo, or /uploads/ MP4/WebM URL.'
        };
    }
    const trimmed = rawUrl.trim();
    if (!trimmed) {
        return {
            ok: true,
            url: '',
            embedUrl: null,
            embedType: 'none',
            provider: 'none',
            hasVideo: false,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }
    if (trimmed.length > 500 || /[\u0000-\u001F\u007F\s<>]/.test(trimmed)) {
        return {
            ok: false,
            code: 'INVALID_VIDEO_URL',
            error: 'Video link contains invalid characters or is too long.'
        };
    }

    // Reject dangerous protocols immediately
    if (/^(?:javascript|data|vbscript|file|blob):/i.test(trimmed) || trimmed.startsWith('//')) {
        return {
            ok: false,
            code: 'INVALID_VIDEO_URL',
            error: 'Only safe https:// YouTube, Vimeo, or relative /uploads/ MP4/WebM video links are allowed.'
        };
    }

    // 1. Relative /uploads/ MP4 or WebM file
    if (trimmed.startsWith('/uploads/')) {
        if (trimmed.includes('..') || !SAFE_UPLOAD_VIDEO_RE.test(trimmed)) {
            return {
                ok: false,
                code: 'INVALID_VIDEO_URL',
                error: 'Uploaded video paths must be under /uploads/ and end in .mp4 or .webm.'
            };
        }
        return {
            ok: true,
            url: trimmed,
            embedUrl: trimmed,
            embedType: 'video',
            provider: 'upload',
            hasVideo: true,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }

    // 2. Strictly https:// YouTube or Vimeo
    let parsed;
    try {
        parsed = new URL(trimmed);
    } catch (_err) {
        return {
            ok: false,
            code: 'INVALID_VIDEO_URL',
            error: 'Please enter a valid https:// YouTube, Vimeo, or /uploads/ MP4/WebM link.'
        };
    }

    if (parsed.protocol !== 'https:') {
        return {
            ok: false,
            code: 'INVALID_VIDEO_URL',
            error: 'External video links must use https:// (YouTube or Vimeo).'
        };
    }

    const host = parsed.hostname.toLowerCase();
    // YouTube variants
    if (host === 'youtu.be' || host === 'www.youtu.be') {
        const seg = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
        if (!YOUTUBE_ID_RE.test(seg)) {
            return {
                ok: false,
                code: 'INVALID_VIDEO_URL',
                error: 'Invalid YouTube short link ID.'
            };
        }
        return {
            ok: true,
            url: trimmed,
            embedUrl: `https://www.youtube-nocookie.com/embed/${seg}?rel=0&modestbranding=1`,
            embedType: 'iframe',
            provider: 'youtube',
            hasVideo: true,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }

    if (
        host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'youtube-nocookie.com' ||
        host === 'www.youtube-nocookie.com'
    ) {
        let videoId = '';
        if (parsed.pathname === '/watch') {
            videoId = String(parsed.searchParams.get('v') || '').trim();
        } else {
            const parts = parsed.pathname.replace(/^\/+/, '').split('/');
            if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
                videoId = parts[1].trim();
            }
        }
        if (!YOUTUBE_ID_RE.test(videoId)) {
            return {
                ok: false,
                code: 'INVALID_VIDEO_URL',
                error: 'Could not extract a valid YouTube video ID from that URL.'
            };
        }
        return {
            ok: true,
            url: trimmed,
            embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
            embedType: 'iframe',
            provider: 'youtube',
            hasVideo: true,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }

    // Vimeo variants
    if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
        const parts = parsed.pathname.replace(/^\/+/, '').split('/').filter(Boolean);
        let vimeoId = '';
        if (host === 'player.vimeo.com' && parts[0] === 'video' && parts[1]) {
            vimeoId = parts[1];
        } else if (parts.length > 0) {
            vimeoId = parts[parts.length - 1];
        }
        if (!VIMEO_ID_RE.test(vimeoId)) {
            return {
                ok: false,
                code: 'INVALID_VIDEO_URL',
                error: 'Invalid Vimeo video URL.'
            };
        }
        return {
            ok: true,
            url: trimmed,
            embedUrl: `https://player.vimeo.com/video/${vimeoId}?dnt=1`,
            embedType: 'iframe',
            provider: 'vimeo',
            hasVideo: true,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };
    }

    return {
        ok: false,
        code: 'INVALID_VIDEO_URL',
        error: 'Only https:// YouTube, Vimeo, or local /uploads/ MP4/WebM video links are supported.'
    };
}

function sanitizeEventKeywords(rawKeywords) {
    if (rawKeywords === undefined || rawKeywords === null) return '';
    const cleaned = String(rawKeywords)
        .replace(/[<>]/g, '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .split(',')
        .map((part) => part.trim().toLowerCase().slice(0, 48))
        .filter(Boolean);
    const unique = [];
    for (let i = 0; i < cleaned.length && unique.length < 18; i += 1) {
        if (!unique.includes(cleaned[i])) unique.push(cleaned[i]);
    }
    return unique.join(',');
}

function parseKeywordsList(placeRow) {
    const slug = resolveCanonicalPlaceSlug(placeRow && placeRow.slug);
    const raw = (placeRow && typeof placeRow.event_keywords === 'string' && placeRow.event_keywords.trim())
        ? placeRow.event_keywords
        : (DEFAULT_PLACE_EVENT_KEYWORDS[slug] || '');
    const list = raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length >= 2);
    if (list.length > 0) return list;

    // Fallback: meaningful words from place name for custom leader landmarks
    const nameWords = String((placeRow && placeRow.name) || '')
        .toLowerCase()
        .split(/[^a-z0-9']+/)
        .filter((w) => w.length >= 4 && !['town', 'plaza', 'island', 'grounds', 'harbor', 'ridge', 'cove', 'pier', 'home'].includes(w));
    return Array.from(new Set(nameWords)).slice(0, 8);
}

function formatTime12h(rawTime) {
    const clean = String(rawTime == null ? '' : rawTime).trim();
    if (!clean) return '';
    if (/\b(?:am|pm)\b/i.test(clean)) {
        return clean.toUpperCase();
    }
    const match = clean.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (!match) return clean.slice(0, 20);
    const h24 = Number(match[1]);
    const mins = match[2];
    if (!Number.isFinite(h24) || h24 < 0 || h24 > 23) return clean.slice(0, 20);
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = (h24 % 12) || 12;
    return `${h12}:${mins} ${period}`;
}

function getPlaceExplainer(placeRow) {
    const slug = resolveCanonicalPlaceSlug(placeRow && placeRow.slug);
    const preset = PLACE_HUB_EXPLAINERS[slug];
    if (preset) {
        const customDesc = String((placeRow && placeRow.description) || '').trim();
        return {
            title: preset.title,
            headline: preset.headline,
            summary: preset.summary,
            placeDescription: customDesc || preset.summary,
            whoItsFor: preset.whoItsFor,
            whatToExpect: [...preset.whatToExpect],
            firstTimerTip: preset.firstTimerTip
        };
    }
    const placeName = String((placeRow && placeRow.name) || 'FOG Gathering').trim();
    const desc = String((placeRow && placeRow.description) || '').trim()
        || `A welcoming Fire of God Ministries community gathering celebrating friendship, joy, and belonging.`;
    return {
        title: placeName,
        headline: `Welcome to ${placeName}!`,
        summary: desc,
        placeDescription: desc,
        whoItsFor: 'Newcomers, friends, students, and community members — everyone is warmly welcome!',
        whatToExpect: [
            'Friendly faces ready to welcome you on arrival',
            'Joyful fellowship, encouraging stories, and shared memories',
            'Zero pressure — explore and connect at your own comfortable pace'
        ],
        firstTimerTip: 'Tap Pre-Register on any upcoming date below to save your quick Check-In pass!'
    };
}

function eventMatchesKeywords(ev, keywords) {
    if (!Array.isArray(keywords) || keywords.length === 0) return false;
    const hay = [
        ev.name,
        ev.prereg_title,
        ev.venue,
        ev.site_other,
        ev.site_name,
        ev.description,
        ev.additional_info
    ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
    if (!hay) return false;
    for (let i = 0; i < keywords.length; i += 1) {
        const kw = keywords[i];
        if (!kw) continue;
        // Short keywords (<= 3 chars like 'gig') match on word boundary so 'digital' doesn't false-match 'gig'
        if (kw.length <= 3) {
            const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (new RegExp(`\\b${escaped}\\b`, 'i').test(hay)) return true;
        } else if (hay.includes(kw)) {
            return true;
        }
    }
    return false;
}

async function getTableSet(db) {
    const rows = await dbAll(db, `SELECT name FROM sqlite_master WHERE type = 'table'`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

async function getColumnSet(db, tableName) {
    if (!/^[a-z0-9_]+$/i.test(tableName)) return new Set();
    const rows = await dbAll(db, `PRAGMA table_info(${tableName})`).catch(() => []);
    return new Set(rows.map((r) => String(r && r.name || '').toLowerCase()));
}

async function findPlaceByIdOrSlug(db, idOrSlug) {
    const raw = String(idOrSlug == null ? '' : idOrSlug).trim();
    if (!raw) return null;
    const cols = await getColumnSet(db, 'koinonia_places');
    const extraCols = [
        cols.has('explainer_video_url') ? 'explainer_video_url' : "'' AS explainer_video_url",
        cols.has('event_keywords') ? 'event_keywords' : "'' AS event_keywords"
    ].join(', ');
    const baseSelect = `SELECT id, slug, name, district_type, icon, description, unlock_hint,
                               portal_target, map_x, map_z, accent_color, is_active, sort_order,
                               ${extraCols}
                        FROM koinonia_places`;

    if (/^\d+$/.test(raw)) {
        const byId = await dbGet(db, `${baseSelect} WHERE id = ?`, [Number(raw)]);
        if (byId) return byId;
    }

    const lower = raw.toLowerCase();
    const direct = await dbGet(db, `${baseSelect} WHERE LOWER(slug) = ?`, [lower]);
    if (direct) return direct;

    const canonical = resolveCanonicalPlaceSlug(lower);
    if (canonical && canonical !== lower) {
        const aliased = await dbGet(db, `${baseSelect} WHERE LOWER(slug) = ?`, [canonical]);
        if (aliased) return aliased;
    }
    return null;
}

async function buildPlaceShowcase(db, placeRow, options = {}) {
    const youthId = options && Number(options.youthId) > 0 ? Number(options.youthId) : null;
    const canEditVideo = Boolean(options && options.canEditVideo);
    const today = getManilaDateKey();
    const canonicalSlug = resolveCanonicalPlaceSlug(placeRow && placeRow.slug);
    const keywords = parseKeywordsList(placeRow);
    const explainer = getPlaceExplainer(placeRow);

    const rawVideoUrl = String((placeRow && placeRow.explainer_video_url) || '').trim();
    const videoCheck = validateAndBuildExplainerVideo(rawVideoUrl);
    const video = videoCheck.ok
        ? {
            url: videoCheck.url,
            embedUrl: videoCheck.embedUrl,
            embedType: videoCheck.embedType,
            provider: videoCheck.provider,
            hasVideo: videoCheck.hasVideo,
            placeholderTitle: videoCheck.placeholderTitle,
            placeholderSubtitle: videoCheck.placeholderSubtitle
        }
        : {
            url: '',
            embedUrl: null,
            embedType: 'none',
            provider: 'none',
            hasVideo: false,
            placeholderTitle: 'Explainer Video Coming Soon',
            placeholderSubtitle: 'A real-life walkthrough video for this gathering will be added here soon!'
        };

    const tableSet = await getTableSet(db);
    let upcomingEvents = [];
    let galleryPhotos = [];

    if (tableSet.has('events')) {
        const evCols = await getColumnSet(db, 'events');
        const hasSitesTable = tableSet.has('sites') && evCols.has('site_id');
        const selectParts = [
            'e.id',
            'e.name',
            'e.event_date',
            evCols.has('time_start') ? 'e.time_start' : "'' AS time_start",
            evCols.has('venue') ? 'e.venue' : "'' AS venue",
            evCols.has('site_other') ? 'e.site_other' : "'' AS site_other",
            evCols.has('prereg_title') ? 'e.prereg_title' : "'' AS prereg_title",
            evCols.has('description') ? 'e.description' : "'' AS description",
            evCols.has('additional_info') ? 'e.additional_info' : "'' AS additional_info",
            evCols.has('created_at') ? 'e.created_at' : "'' AS created_at",
            evCols.has('poster')
                ? "CASE WHEN e.poster IS NOT NULL AND TRIM(e.poster) <> '' THEN 1 ELSE 0 END AS has_poster"
                : '0 AS has_poster',
            evCols.has('prereg_banner')
                ? "CASE WHEN e.prereg_banner IS NOT NULL AND TRIM(e.prereg_banner) <> '' THEN 1 ELSE 0 END AS has_prereg_banner"
                : '0 AS has_prereg_banner',
            hasSitesTable ? "COALESCE(s.name, '') AS site_name" : "'' AS site_name"
        ];
        const joinSql = hasSitesTable ? 'LEFT JOIN sites s ON s.id = e.site_id' : '';
        const allEvents = await dbAll(
            db,
            `SELECT ${selectParts.join(', ')}
             FROM events e
             ${joinSql}
             ORDER BY e.event_date DESC, e.id DESC
             LIMIT 250`
        ).catch(() => []);

        const matchedEvents = allEvents.filter((ev) => eventMatchesKeywords(ev, keywords));

        // 1. Live upcoming matching events (Asia/Manila >= today, nearest-first, max 5)
        const upcomingMatched = matchedEvents
            .filter((ev) => String(ev.event_date || '') >= today)
            .sort((a, b) => {
                const da = String(a.event_date || '');
                const dbStr = String(b.event_date || '');
                if (da !== dbStr) return da.localeCompare(dbStr);
                return Number(a.id) - Number(b.id);
            })
            .slice(0, 5);

        const upcomingIds = upcomingMatched.map((e) => Number(e.id));
        const preRegCountMap = new Map();
        const myPreRegSet = new Set();

        if (upcomingIds.length > 0 && tableSet.has('pre_registrations')) {
            const ph = upcomingIds.map(() => '?').join(',');
            const cntRows = await dbAll(
                db,
                `SELECT event_id, COUNT(*) AS cnt
                 FROM pre_registrations
                 WHERE event_id IN (${ph})
                 GROUP BY event_id`,
                upcomingIds
            ).catch(() => []);
            for (const r of cntRows) {
                preRegCountMap.set(Number(r.event_id), Number(r.cnt) || 0);
            }
            if (youthId) {
                const myRows = await dbAll(
                    db,
                    `SELECT event_id
                     FROM pre_registrations
                     WHERE youth_id = ? AND event_id IN (${ph})`,
                    [youthId, ...upcomingIds]
                ).catch(() => []);
                for (const r of myRows) {
                    myPreRegSet.add(Number(r.event_id));
                }
            }
        }

        upcomingEvents = upcomingMatched.map((ev) => {
            const id = Number(ev.id);
            const hasPoster = Number(ev.has_poster) === 1 || Number(ev.has_prereg_banner) === 1;
            const title = String(ev.prereg_title || ev.name || 'FOG Gathering').trim().slice(0, 110);
            const venue = String(ev.venue || '').trim().slice(0, 96);
            const siteName = String(ev.site_name || ev.site_other || '').trim().slice(0, 80);
            return {
                id,
                title,
                eventDate: String(ev.event_date || '').trim(),
                eventTime12h: formatTime12h(ev.time_start),
                venue: venue || siteName || 'Fire of God Ministries',
                siteName: siteName || venue || 'FOG Center',
                posterUrl: hasPoster ? `/api/events/${id}/media/poster` : null,
                preRegistered: youthId ? myPreRegSet.has(id) : false,
                preRegCount: preRegCountMap.get(id) || 0
            };
        });

        // 2. Event Highlights Photo Gallery (Strictly latest to oldest: e.event_date DESC, p.created_at DESC, max 24)
        const matchedIds = matchedEvents.map((e) => Number(e.id));
        const eventMetaById = new Map();
        for (const ev of matchedEvents) {
            eventMetaById.set(Number(ev.id), ev);
        }

        const eventsWithPhotos = new Set();
        const combinedPhotos = [];

        if (matchedIds.length > 0 && tableSet.has('event_photos')) {
            const epCols = await getColumnSet(db, 'event_photos');
            const ph = matchedIds.map(() => '?').join(',');
            const createdExpr = epCols.has('created_at') ? 'p.created_at' : "'' AS created_at";
            const captionExpr = epCols.has('caption') ? 'p.caption' : "'' AS caption";
            const photoRows = await dbAll(
                db,
                `SELECT p.id, p.event_id, p.url, ${captionExpr}, ${createdExpr},
                        e.name AS event_name, e.event_date AS event_date
                 FROM event_photos p
                 INNER JOIN events e ON e.id = p.event_id
                 WHERE p.event_id IN (${ph})
                 ORDER BY e.event_date DESC, COALESCE(p.created_at, '') DESC, p.id DESC
                 LIMIT 48`,
                matchedIds
            ).catch(() => []);

            for (const row of photoRows) {
                const url = String(row.url || '').trim();
                if (!url || !SAFE_GALLERY_URL_RE.test(url) || url.startsWith('data:')) continue;
                const eid = Number(row.event_id);
                eventsWithPhotos.add(eid);
                combinedPhotos.push({
                    id: `photo-${Number(row.id)}`,
                    url,
                    eventId: eid,
                    eventTitle: String(row.event_name || 'FOG Gathering').trim().slice(0, 110),
                    eventDate: String(row.event_date || '').trim(),
                    caption: String(row.caption || '').trim().slice(0, 160),
                    _sortCreated: String(row.created_at || ''),
                    _sortId: Number(row.id) || 0
                });
            }
        }

        // Fallback to event poster URL for matching events that have no uploaded highlight photos yet
        for (const ev of matchedEvents) {
            const eid = Number(ev.id);
            if (eventsWithPhotos.has(eid)) continue;
            const hasPoster = Number(ev.has_poster) === 1 || Number(ev.has_prereg_banner) === 1;
            if (!hasPoster) continue;
            combinedPhotos.push({
                id: `poster-${eid}`,
                url: `/api/events/${eid}/media/poster`,
                eventId: eid,
                eventTitle: String(ev.name || ev.prereg_title || 'FOG Gathering').trim().slice(0, 110),
                eventDate: String(ev.event_date || '').trim(),
                caption: 'Event Poster',
                _sortCreated: String(ev.created_at || ''),
                _sortId: eid
            });
        }

        combinedPhotos.sort((a, b) => {
            if (a.eventDate !== b.eventDate) return b.eventDate.localeCompare(a.eventDate);
            if (a._sortCreated !== b._sortCreated) return b._sortCreated.localeCompare(a._sortCreated);
            return b._sortId - a._sortId;
        });

        galleryPhotos = combinedPhotos.slice(0, 24).map(({ _sortCreated, _sortId, ...safePhoto }) => safePhoto);
    }

    return {
        ok: true,
        place: {
            id: Number(placeRow.id),
            slug: String(placeRow.slug),
            canonicalSlug,
            name: String(placeRow.name || ''),
            icon: String(placeRow.icon || '🔥'),
            districtType: String(placeRow.district_type || 'custom'),
            portalTarget: String(placeRow.portal_target || 'events'),
            accentColor: String(placeRow.accent_color || '#EA580C'),
            eventKeywords: String(placeRow.event_keywords || DEFAULT_PLACE_EVENT_KEYWORDS[canonicalSlug] || ''),
            explainerVideoUrl: video.url
        },
        explainer,
        video,
        upcomingEvents,
        galleryPhotos,
        canEditVideo,
        pastoralNote: 'Every real-life FOG gathering is a warm open door for curiosity, friendship, and joy — never a holiness score.'
    };
}

module.exports = {
    PLACE_SLUG_ALIASES,
    ALPHA_PLACE_SLUGS,
    PLACE_HUB_EXPLAINERS,
    resolveCanonicalPlaceSlug,
    validateAndBuildExplainerVideo,
    sanitizeEventKeywords,
    parseKeywordsList,
    formatTime12h,
    getPlaceExplainer,
    findPlaceByIdOrSlug,
    buildPlaceShowcase
};
