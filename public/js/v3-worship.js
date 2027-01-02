// ==============================================================================
// FIRE OF GOD (FOG) — WORSHIP HUB V2.8 (ON-SCREEN LINE TIMING NUDGE DOCK)
// Features: Official FOG Branding, Crisp SVG Icons, 4-Zone FOG Stage Player,
// 8-Track Mixer (6 Musical Stems + Pitch-Bypass Click + MD Voice Cue), Live
// Safety Locks, Quantized Audio Regions (Arm-vs-Jump + 40ms Crossfade), Per-Line
// Timestamp & Scroll Editor, On-Screen Right-Click / Long-Press Timing Nudge
// Dock (Back/Forward Adjust, Test -2s Audition & Ripple Shift), Live Queue +
// Loop/Autoplay, 1-Tap Offline Setlist Audio Packs + Smart Storage Manager +
// Past-Setlist Deduplicated Cleanup, Lyrics-Only Timer, & Continuous Live MD
// Screen Mirror Sync.
// Security: 100% delegated DOM events (zero inline dynamic onclick handlers).
// ==============================================================================

window.V3Worship = {
    OFFLINE_CACHE_KEY: 'fog_worship_offline_v2',
    WORSHIP_OFFLINE_AUDIO_META_KEY: 'fog_worship_offline_audio_meta_v1',
    DARK_STAGE_KEY: 'fog_worship_stage_dark',
    SAFETY_LOCKS_KEY: 'fog_worship_safety_locks_v1',

    _isHooked: false,
    _eventsBound: false,
    _loaded: false,
    _loadInFlight: null,
    _isOffline: false,
    _offlineSavedAt: null,
    _scrollSaveTimer: null,
    _hubToastTimer: null,
    _offlineCleanupDismissed: false,
    _offlineAudioDownload: {
        active: false,
        setlistId: 0,
        mode: 'main',
        done: 0,
        total: 0,
        bytes: 0,
        controller: null
    },

    _data: {
        songs: [],
        setlists: [],
        teamDirectory: [],
        blockouts: [],
        myBlockouts: [],
        myInvites: [],
        activeLiveSessions: [],
        canDelete: false,
        canOverrideLiveMd: false,
        currentYouthId: 0,
        manilaNow: ''
    },

    _lineupFilter: 'upcoming',
    _lineupPage: 1,
    _lineupPageSize: 5,
    _openDetailSetlistId: 0,
    _songFilter: 'all',
    _calYear: new Date().getFullYear(),
    _calMonth: new Date().getMonth(),
    _calSelectedDate: '',

    _safetyLocks: {
        doubleStop: true,
        lockScrub: false,
        stopConfirmUntil: 0,
        stopConfirmTimer: null
    },

    _liveMode: 'off', // 'off' | 'md' | 'follower'
    _followerSynced: true,
    _applyingRemoteScroll: false,
    _remoteScrollClearTimer: null,
    _live: {
        activeSessions: [],
        pollTimer: null,
        mode: 'off', // 'off' | 'host' | 'follower'
        setlistId: 0,
        eventSource: null,
        viewerCount: 0,
        lastCueSeq: 0,
        cueToastTimer: null,
        followerSynced: true,
        lastRemoteState: null,
        cueVoiceEnabled: true,
        lastPlayheadBroadcast: 0,
        lastLiveBroadcast: null,
        lastBroadcastAt: 0,
        lastManualScrollRatio: -1,
        manualScrollSettleTimer: null,
        lastAppliedScrollRatio: -1
    },

    _drag: {
        setlistId: 0,
        mappingId: 0,
        touchRow: null,
        touchSetlistId: 0,
        queueFromIdx: -1
    },

    _lineHold: {
        timer: null,
        pointerId: null,
        startX: 0,
        startY: 0,
        lineIdx: -1,
        suppressClickUntil: 0
    },

    _studio: {
        song: null,
        setlistId: 0,
        baseKey: 'C',
        transpose: 0,
        capo: 0,
        view: 'chords',
        viewExpanded: false,
        fontSize: 16,
        darkStage: true,
        sidePanelOpen: true,
        sideTab: 'queue', // 'queue' | 'md' | 'mixer'
        queueAdderOpen: false,
        queueSearch: '',
        autoScrollRaf: null,
        autoScrollLastTs: 0,
        autoScrollAccum: 0,
        autoScrollRunning: false,
        autoScrollPausedUntil: 0,
        scrollSpeed: 1.0,
        syncOffset: 0,
        wakeLock: null,
        ytVisible: false,
        playlist: [],
        playlistIndex: 0,
        queue: [],
        queueIndex: 0,
        loopSong: false,
        autoplayNext: true,
        deckSemitones: 0,
        syncPitch: true,
        loopA: 0,
        loopB: 0,
        loopEnabled: false,
        hasPlayableAudio: false,
        isSilentTimerMode: false,
        audioLoadError: '',
        audioLoadPartialMsg: '',
        beatSnapEnabled: false,
        sections: [],
        regions: [],
        activeSectionIdx: -1,
        activeRegionIdx: -1,
        armedRegionIdx: -1,
        syncTimings: [],
        syncableLineIndices: [],
        syncableLinesMeta: [],
        activeSyncLineIdx: -1,
        syncRecording: false,
        syncDraftTimings: [],
        syncNextCursor: 0,
        inlineMenuLineIdx: -1,
        inlineNudgeLineIdx: -1,
        inlineNudgeOriginalTimings: null,
        inlineNudgeDirty: false,
        inlineNudgeShiftBelow: false
    },

    _REGION_COLORS: ['#0EA5E9', '#3B82F6', '#8B5CF6', '#EA580C', '#E11D48', '#10B981', '#F59E0B', '#64748B'],

    _SHARPS: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _FLATS:  ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
    _FLAT_KEYS: new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']),
    _NASHVILLE: ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'],

    renderIcon: function(name, cls) {
        const c = cls ? `ws-svg-icon ${cls}` : 'ws-svg-icon';
        const icons = {
            play: `<svg class="${c}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
            pause: `<svg class="${c}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
            stop: `<svg class="${c}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>`,
            next: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`,
            prev: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/></svg>`,
            loop: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>`,
            radio: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>`,
            copy: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
            bell: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
            trash: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>`,
            edit: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
            key: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>`,
            sun: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
            moon: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
            lock: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
            mic: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>`,
            volume: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`,
            music: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`,
            sliders: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/></svg>`,
            clock: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
            check: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
            plus: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
            refresh: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>`,
            jump: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/></svg>`,
            calendar: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
            drums: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="9" rx="8" ry="3.5"/><path d="M4 9v7c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5V9"/><line x1="7" y1="12" x2="10" y2="18.5"/><line x1="17" y1="12" x2="14" y2="18.5"/><line x1="5" y1="3" x2="11" y2="8"/><line x1="19" y1="3" x2="13" y2="8"/></svg>`,
            bass: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 3l3 3-7 7"/><path d="M11 10c-2.5 0-5 2-5 5.5 0 2.5 1.8 4.5 4.2 4.5 2.7 0 4.8-2 4.8-4.8 0-1.2-.4-2.2-1-3"/><circle cx="10" cy="15.5" r="1.4"/></svg>`,
            guitar: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 2.5l2 2-6.2 6.2"/><path d="M13 10.5c-1.8-.8-4-.3-5.2 1.2-1 1.2-1.2 2.7-2.6 3.6-1.5 1-2.2 2.8-1.4 4.5.9 1.9 3.2 2.6 5.2 1.6 1.5-.7 2.2-2.2 3.5-2.8 1.9-.9 3.1-3.1 2.2-5.1"/><circle cx="9.8" cy="15.5" r="1.3"/></svg>`,
            piano: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="8" y1="4" x2="8" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="16" y1="4" x2="16" y2="20"/><rect x="6.5" y="4" width="3" height="9" fill="currentColor"/><rect x="14.5" y="4" width="3" height="9" fill="currentColor"/></svg>`,
            metronome: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 20L10.2 4h3.6L18 20H6z"/><line x1="12" y1="16" x2="17.5" y2="6.5"/><circle cx="15.5" cy="10" r="1.4" fill="currentColor"/></svg>`,
            cue: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5"/><path d="M19 7a7 7 0 0 1 0 10"/></svg>`,
            download: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
            pin: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`,
            storage: `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/></svg>`
        };
        return icons[name] || '';
    },

    // Common open & slash guitar voicings: [E2, A2, D3, G3, B3, E4] (-1 = muted, 0 = open, >0 = fret)
    _GUITAR_VOICINGS: {
        'C':     [-1, 3, 2, 0, 1, 0],
        'Cm':    [-1, 3, 5, 5, 4, 3],
        'C7':    [-1, 3, 2, 3, 1, 0],
        'Cmaj7': [-1, 3, 2, 0, 0, 0],
        'Cadd9': [-1, 3, 2, 0, 3, 3],
        'Csus4': [-1, 3, 3, 0, 1, 1],
        'C/E':   [0, 3, 2, 0, 1, 0],
        'C/G':   [3, 3, 2, 0, 1, 0],
        'D':     [-1, -1, 0, 2, 3, 2],
        'Dm':    [-1, -1, 0, 2, 3, 1],
        'D7':    [-1, -1, 0, 2, 1, 2],
        'Dmaj7': [-1, -1, 0, 2, 2, 2],
        'Dm7':   [-1, -1, 0, 2, 1, 1],
        'Dsus2': [-1, -1, 0, 2, 3, 0],
        'Dsus4': [-1, -1, 0, 2, 3, 3],
        'D/F#':  [2, 0, 0, 2, 3, 2],
        'E':     [0, 2, 2, 1, 0, 0],
        'Em':    [0, 2, 2, 0, 0, 0],
        'E7':    [0, 2, 0, 1, 0, 0],
        'Em7':   [0, 2, 2, 0, 3, 0],
        'Esus4': [0, 2, 2, 2, 0, 0],
        'E/G#':  [4, 2, 2, 1, 0, 0],
        'Em/D':  [-1, -1, 0, 0, 0, 0],
        'F':     [1, 3, 3, 2, 1, 1],
        'Fm':    [1, 3, 3, 1, 1, 1],
        'Fmaj7': [-1, -1, 3, 2, 1, 0],
        'Fadd9': [-1, -1, 3, 2, 1, 3],
        'F/A':   [-1, 0, 3, 2, 1, 1],
        'G':     [3, 2, 0, 0, 0, 3],
        'Gm':    [3, 5, 5, 3, 3, 3],
        'G7':    [3, 2, 0, 0, 0, 1],
        'Gsus4': [3, 3, 0, 0, 1, 3],
        'G/B':   [-1, 2, 0, 0, 3, 3],
        'G/D':   [-1, -1, 0, 0, 0, 3],
        'A':     [-1, 0, 2, 2, 2, 0],
        'Am':    [-1, 0, 2, 2, 1, 0],
        'A7':    [-1, 0, 2, 0, 2, 0],
        'Am7':   [-1, 0, 2, 0, 1, 0],
        'Amaj7': [-1, 0, 2, 1, 2, 0],
        'Asus2': [-1, 0, 2, 2, 0, 0],
        'Asus4': [-1, 0, 2, 2, 3, 0],
        'A/C#':  [-1, 4, 2, 2, 2, 0],
        'Am/G':  [3, 0, 2, 2, 1, 0],
        'B':     [-1, 2, 4, 4, 4, 2],
        'Bm':    [-1, 2, 4, 4, 3, 2],
        'B7':    [-1, 2, 1, 2, 0, 2],
        'Bm7':   [-1, 2, 4, 2, 3, 2],
        'Bb':    [-1, 1, 3, 3, 3, 1],
        'Bbm':   [-1, 1, 3, 3, 2, 1],
        'F#m':   [2, 4, 4, 2, 2, 2],
        'C#m':   [-1, 4, 6, 6, 5, 4],
        'G#m':   [4, 6, 6, 4, 4, 4]
    },

    init: function() {
        try {
            const savedDark = localStorage.getItem(this.DARK_STAGE_KEY);
            if (savedDark !== null) this._studio.darkStage = (savedDark === '1');
            const savedLocks = localStorage.getItem(this.SAFETY_LOCKS_KEY);
            if (savedLocks) {
                const parsed = JSON.parse(savedLocks);
                if (parsed && typeof parsed === 'object') {
                    if (typeof parsed.doubleStop === 'boolean') this._safetyLocks.doubleStop = parsed.doubleStop;
                    if (typeof parsed.lockScrub === 'boolean') this._safetyLocks.lockScrub = parsed.lockScrub;
                }
            }
        } catch (_) {}
        this._studio.sidePanelOpen = (typeof window !== 'undefined' && window.innerWidth >= 900);
        this.hookIntoLifecycle();
        this.bindDomEvents();
        this.bindAudioCallbacks();
        this.applySafetyLocksUi();
        this.updateOfflineStatusPill();
        this.renderOfflineCleanupBanner();
    },

    // Offline-tab hydration aliases used by app.js offline-readonly switcher
    loadSongs: function() { return this.loadModule(); },
    loadSetlists: function() { return this.loadModule(); },

    getSession: function() {
        try {
            const session = JSON.parse(localStorage.getItem('fog_user'));
            return session || { username: null, member: null };
        } catch (_) {
            return { username: null, member: null };
        }
    },

    hookIntoLifecycle: function() {
        if (this._isHooked) return;
        this._isHooked = true;

        if (typeof window.switchTab === 'function') {
            const origSwitchTab = window.switchTab;
            window.switchTab = function(tabId) {
                origSwitchTab(tabId);
                if (tabId === 'worshipTab') {
                    V3Worship.loadModule();
                } else {
                    V3Worship.stopLiveActivePolling();
                }
            };
        }

        // Watch #worshipTab class changes so offline-readonly direct tab switches also hydrate immediately
        const worshipTabEl = document.getElementById('worshipTab');
        if (worshipTabEl && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                if (worshipTabEl.classList.contains('active') && (!this._loaded || this._isOffline)) {
                    this.loadModule();
                }
            });
            obs.observe(worshipTabEl, { attributes: true, attributeFilter: ['class'] });
        }

        window.addEventListener('online', () => {
            this._isOffline = false;
            this.updateOfflineStatusPill();
            const tab = document.getElementById('worshipTab');
            if (tab && tab.classList.contains('active')) {
                this.loadModule();
            }
        });
        window.addEventListener('offline', () => {
            this._isOffline = true;
            this.updateOfflineStatusPill();
        });

        document.addEventListener('visibilitychange', () => {
            const modal = document.getElementById('worshipStudioModal');
            if (document.visibilityState === 'visible' && modal && modal.classList.contains('active')) {
                this.requestWakeLock();
            }
        });
    },

    esc: function(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },
    escapeHtml: function(str) { return this.esc(str); },
    cleanTextEntities: function(str) {
        if (str == null || str === '') return '';
        const map = {
            nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
            amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
            lsquo: "'", rsquo: "'", sbquo: "'", prime: "'",
            ldquo: '"', rdquo: '"', bdquo: '"', laquo: '"', raquo: '"',
            ndash: '-', mdash: '-', minus: '-', hyphen: '-',
            hellip: '...', colon: ':', semi: ';', excl: '!', quest: '?',
            comma: ',', period: '.', sol: '/', lpar: '(', rpar: ')',
            lsqb: '[', rsqb: ']', lcub: '{', rcub: '}', num: '#',
            ast: '*', plus: '+', equals: '=', percnt: '%', times: 'x',
            sharp: '#', flat: 'b'
        };
        let out = String(str);
        for (let pass = 0; pass < 2; pass++) {
            const next = out
                .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, function(full, name) {
                    const hit = map[name] || map[name.toLowerCase()];
                    return hit !== undefined ? hit : full;
                })
                .replace(/&#x([0-9a-fA-F]+);/g, function(full, hex) {
                    const cp = parseInt(hex, 16);
                    if (!Number.isFinite(cp) || cp < 0 || cp > 0x10FFFF) return '';
                    if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) return '';
                    try { return String.fromCodePoint(cp); } catch (_) { return full; }
                })
                .replace(/&#([0-9]+);/g, function(full, dec) {
                    const cp = parseInt(dec, 10);
                    if (!Number.isFinite(cp) || cp < 0 || cp > 0x10FFFF) return '';
                    if (cp < 32 && cp !== 9 && cp !== 10 && cp !== 13) return '';
                    try { return String.fromCodePoint(cp); } catch (_) { return full; }
                });
            if (next === out) break;
            out = next;
        }
        return out
            .replace(/[\u2018\u2019\u201A\u201B\u2032\u02BC]/g, "'")
            .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
            .replace(/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-')
            .replace(/\u2026/g, '...')
            .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ')
            .replace(/[\u200B\u200C\u200D\uFEFF\u00AD]/g, '')
            .replace(/\u266F/g, '#')
            .replace(/\u266D/g, 'b');
    },

    todayYMD: function() {
        if (this._data.manilaNow && /^\d{4}-\d{2}-\d{2}/.test(this._data.manilaNow)) {
            return this._data.manilaNow.slice(0, 10);
        }
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    },

    api: async function(url, options = {}) {
        try {
            const res = await fetch(url, { credentials: 'same-origin', ...options });
            let data = null;
            try { data = await res.json(); } catch (_) {}
            return { ok: res.ok, status: res.status, data, networkError: false };
        } catch (err) {
            return { ok: false, status: 0, data: { error: 'Network unavailable (Offline Mode).' }, networkError: true };
        }
    },

    guardOnlineWrite: function(actionName) {
        if (this._isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            alert(`Offline Mode: "${actionName || 'This change'}" requires an internet connection. Your Setlists, Chords, Transpose, Capo, and Chord Diagrams remain 100% available offline.`);
            return false;
        }
        return true;
    },

    confirmAction: function(msg, fn) {
        if (typeof window.triggerActionConfirmation === 'function') {
            window.triggerActionConfirmation(msg, fn);
        } else if (window.confirm(msg)) {
            fn();
        }
    },

    // ==========================================================================
    // DELEGATED DOM EVENT BINDING (ZERO INLINE DYNAMIC HANDLERS)
    // ==========================================================================
    bindDomEvents: function() {
        if (this._eventsBound) return;
        this._eventsBound = true;

        const scopeIds = [
            'worshipTab',
            'worshipSetlistDetailModal',
            'worshipOfflineManagerModal',
            'worshipSetlistModal',
            'worshipAssignModal',
            'worshipAddSongToLineupModal',
            'worshipImportModal',
            'editSongModal',
            'worshipStudioModal',
            'worshipAudioPlayer'
        ];

        const handleScopedClick = (e) => {
            if (this._lineHold && this._lineHold.suppressClickUntil && Date.now() < this._lineHold.suppressClickUntil) {
                this._lineHold.suppressClickUntil = 0;
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            const lineMenu = document.getElementById('wsLineTimingMenu');
            if (lineMenu && lineMenu.style.display !== 'none' && !e.target.closest('#wsLineTimingMenu')) {
                this.closeLineTimingMenu();
                return;
            }

            const chordTok = e.target.closest('.ws-chord-token.is-clickable');
            if (chordTok && chordTok.dataset.chord && !this._studio.syncRecording) {
                e.stopPropagation();
                this.openChordDiagramPopover(chordTok.dataset.chord, chordTok.dataset.sounding || chordTok.dataset.chord);
                return;
            }

            const popover = document.getElementById('wsChordDiagramPopover');
            if (popover && popover.style.display !== 'none' && !e.target.closest('#wsChordDiagramPopover')) {
                if (!e.target.closest('[data-action="close-chord-popover"]')) {
                    this.closeChordDiagramPopover();
                }
            }

            const safetyMenu = document.getElementById('wsSafetyLockMenu');
            if (safetyMenu && safetyMenu.style.display !== 'none' && !e.target.closest('.ws-safety-lock-wrap')) {
                safetyMenu.style.display = 'none';
            }

            const clickedLine = e.target.closest('.ws-chord-line[data-line-idx]');
            if (clickedLine && this._studio.syncRecording && !e.target.closest('[data-action]')) {
                const lIdx = Number(clickedLine.dataset.lineIdx);
                if (Number.isInteger(lIdx)) {
                    this.stampSpecificSyncLine(lIdx);
                    return;
                }
            }

            const syncedLine = e.target.closest('.ws-chord-line.is-synced');
            if (syncedLine && !e.target.closest('.ws-chord-token.is-clickable') && !this._studio.syncRecording) {
                const sec = parseFloat(syncedLine.dataset.syncTime);
                if (Number.isFinite(sec) && window.WorshipAudioEngine) {
                    window.WorshipAudioEngine.seek(Math.max(0, sec - (this._studio.syncOffset || 0)));
                }
                return;
            }

            const actionEl = e.target.closest('[data-action]');
            if (!actionEl) return;
            const action = actionEl.dataset.action;
            this.dispatchAction(action, actionEl, e);
        };

        const handleScopedDblClick = (e) => {
            const pad = e.target.closest('.ws-section-pill[data-region-idx]');
            if (pad) {
                e.preventDefault();
                this.jumpToRegionNow(Number(pad.dataset.regionIdx));
            }
        };

        const handleScopedInput = (e) => {
            const id = e.target.id;
            if (id === 'wsLineupSearch') {
                this._lineupPage = 1;
                return this.renderLineups();
            }
            if (id === 'wsSongSearch') return this.renderSongs();
            if (id === 'wsAssignMemberSearch') return this.renderAssignMemberOptions();
            if (id === 'wsPickerSearchInput') return this.renderSongPickerResults();
            if (id === 'wsQueueAdderSearch') {
                this._studio.queueSearch = e.target.value || '';
                return this.renderQueuePanel();
            }
            if (id === 'wsDeckSeek') return this.deckSeek(e.target.value);
            if (id === 'wsDeckTempo') return this.setDeckTempo(e.target.value);
            if (e.target.dataset && e.target.dataset.action === 'stem-vol') {
                return this.setStemVol(e.target.dataset.slot, e.target.value);
            }
        };

        const handleScopedChange = (e) => {
            const id = e.target.id;
            if (id === 'wsLineupFilterSelect') return this.setLineupFilter(e.target.value);
            if (id === 'wsLineupPageSizeSelect') return this.setLineupPageSize(e.target.value);
            if (id === 'wsStudioCapo') return this.setStudioCapo(e.target.value);
            if (id === 'wsSyncAudioPitch') return this.onSyncPitchToggle();
            if (id === 'wsBeatSnapToggle') {
                this._studio.beatSnapEnabled = Boolean(e.target.checked);
                return;
            }
            if (id === 'wsMdVoiceCueToggle') {
                this._live.cueVoiceEnabled = Boolean(e.target.checked);
                return;
            }
            if (id === 'wsNudgeRippleToggle') {
                this._studio.inlineNudgeShiftBelow = Boolean(e.target.checked);
                return;
            }
            if (e.target.dataset && e.target.dataset.action === 'toggle-safety-lock') {
                return this.toggleSafetyLock(e.target.dataset.lock, Boolean(e.target.checked));
            }
            if (e.target.dataset && e.target.dataset.action === 'reg-edit-field') {
                return this.updateRegionField(Number(e.target.dataset.regionIdx), e.target.dataset.field, e.target.value);
            }
            if (e.target.dataset && e.target.dataset.action === 'ts-edit-input') {
                return this.setLineTimestampFromInput(Number(e.target.dataset.lineIdx), e.target.value);
            }
            if (e.target.dataset && e.target.dataset.action === 'upload-media-slot') {
                return this.uploadMediaSlot(Number(e.target.dataset.songId), e.target.dataset.slot, e.target);
            }
        };

        const handleScopedSubmit = (e) => {
            const form = e.target;
            if (!form) return;
            if (form.id === 'wsLineupForm') return this.saveLineup(e);
            if (form.id === 'wsBlockoutForm') return this.addBlockout(e);
            if (form.id === 'wsImportSaveForm') return this.saveImportedSong(e);
            if (form.id === 'editSongForm') return this.saveSong(e);
            if (form.dataset && form.dataset.action === 'post-lineup-comment') {
                return this.postLineupComment(e, Number(form.dataset.setlistId), form);
            }
            if (form.dataset && form.dataset.action === 'send-custom-cue') {
                e.preventDefault();
                const inp = form.querySelector('input');
                const text = inp ? inp.value.trim() : '';
                if (text) {
                    this.broadcastLiveCue(text);
                    inp.value = '';
                }
            }
        };

        scopeIds.forEach((id) => {
            const el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('click', handleScopedClick);
            el.addEventListener('dblclick', handleScopedDblClick);
            el.addEventListener('input', handleScopedInput);
            el.addEventListener('change', handleScopedChange);
            el.addEventListener('submit', handleScopedSubmit);
        });

        // Drag-and-Drop Reordering inside Live Queue Panel
        const queuePanel = document.getElementById('wsStageQueuePanel');
        if (queuePanel) {
            queuePanel.addEventListener('dragstart', (e) => {
                const row = e.target.closest('.ws-queue-item[data-queue-idx]');
                if (!row) return;
                this._drag.queueFromIdx = Number(row.dataset.queueIdx);
                if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
            });
            queuePanel.addEventListener('dragover', (e) => {
                const row = e.target.closest('.ws-queue-item[data-queue-idx]');
                if (!row || this._drag.queueFromIdx < 0) return;
                e.preventDefault();
                queuePanel.querySelectorAll('.ws-queue-item.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                row.classList.add('is-drag-over');
            });
            queuePanel.addEventListener('drop', (e) => {
                const row = e.target.closest('.ws-queue-item[data-queue-idx]');
                if (!row || this._drag.queueFromIdx < 0) return;
                e.preventDefault();
                const toIdx = Number(row.dataset.queueIdx);
                const fromIdx = this._drag.queueFromIdx;
                this._drag.queueFromIdx = -1;
                queuePanel.querySelectorAll('.ws-queue-item.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                if (fromIdx !== toIdx) this.reorderQueueItem(fromIdx, toIdx);
            });
            queuePanel.addEventListener('dragend', () => {
                this._drag.queueFromIdx = -1;
                queuePanel.querySelectorAll('.ws-queue-item.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
            });
        }

        // Desktop & Touch Drag-and-Drop Reordering on Setlist Songs (List & Details Modal)
        const bindSetlistSongDrag = (rootBox) => {
            if (!rootBox) return;
            rootBox.addEventListener('dragstart', (e) => {
                const row = e.target.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!row) return;
                this._drag.setlistId = Number(row.dataset.setlistId);
                this._drag.mappingId = Number(row.dataset.mappingId);
                row.classList.add('is-dragging');
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    try { e.dataTransfer.setData('text/plain', String(this._drag.mappingId)); } catch (_) {}
                }
            });

            rootBox.addEventListener('dragover', (e) => {
                const row = e.target.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!row || Number(row.dataset.setlistId) !== this._drag.setlistId) return;
                e.preventDefault();
                rootBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                if (Number(row.dataset.mappingId) !== this._drag.mappingId) {
                    row.classList.add('is-drag-over');
                }
            });

            rootBox.addEventListener('drop', (e) => {
                const targetRow = e.target.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!targetRow || Number(targetRow.dataset.setlistId) !== this._drag.setlistId) return;
                e.preventDefault();
                const targetMappingId = Number(targetRow.dataset.mappingId);
                const srcMappingId = this._drag.mappingId;
                const setlistId = this._drag.setlistId;
                rootBox.querySelectorAll('.ws-setlist-song-row').forEach((r) => r.classList.remove('is-dragging', 'is-drag-over'));
                if (srcMappingId && targetMappingId && srcMappingId !== targetMappingId) {
                    this.reorderSetlistSongByDrop(setlistId, srcMappingId, targetMappingId);
                }
            });

            rootBox.addEventListener('dragend', () => {
                rootBox.querySelectorAll('.ws-setlist-song-row').forEach((r) => r.classList.remove('is-dragging', 'is-drag-over'));
                this._drag.setlistId = 0;
                this._drag.mappingId = 0;
            });

            // Mobile Touch Drag Reordering via ⋮⋮ handle
            rootBox.addEventListener('touchstart', (e) => {
                const handle = e.target.closest('.ws-drag-handle');
                if (!handle) return;
                const row = handle.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!row) return;
                this._drag.touchRow = row;
                this._drag.touchSetlistId = Number(row.dataset.setlistId);
                row.classList.add('is-dragging');
            }, { passive: true });

            rootBox.addEventListener('touchmove', (e) => {
                if (!this._drag.touchRow || !e.touches || !e.touches[0]) return;
                e.preventDefault();
                const t = e.touches[0];
                const under = document.elementFromPoint(t.clientX, t.clientY);
                const targetRow = under ? under.closest('.ws-setlist-song-row[data-mapping-id]') : null;
                rootBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                if (targetRow && targetRow !== this._drag.touchRow && Number(targetRow.dataset.setlistId) === this._drag.touchSetlistId) {
                    targetRow.classList.add('is-drag-over');
                }
            }, { passive: false });

            rootBox.addEventListener('touchend', () => {
                if (!this._drag.touchRow) return;
                const srcRow = this._drag.touchRow;
                const setlistId = this._drag.touchSetlistId;
                const targetRow = rootBox.querySelector('.ws-setlist-song-row.is-drag-over');
                srcRow.classList.remove('is-dragging');
                rootBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                this._drag.touchRow = null;
                this._drag.touchSetlistId = 0;
                if (targetRow && targetRow !== srcRow) {
                    this.reorderSetlistSongByDrop(setlistId, Number(srcRow.dataset.mappingId), Number(targetRow.dataset.mappingId));
                }
            });
        };
        bindSetlistSongDrag(document.getElementById('worshipSetlistsContainer'));
        bindSetlistSongDrag(document.getElementById('worshipSetlistDetailModal'));

        // Manual scroll nudge detection, Live MD scroll mirror & Line Timing Right-Click / Long-Press triggers
        const sheet = this.getSheetScrollEl();
        if (sheet) {
            const pauseAutoScrollBriefly = () => {
                if (this._studio.autoScrollRunning) {
                    this._studio.autoScrollPausedUntil = Date.now() + 1400;
                }
            };
            sheet.addEventListener('touchstart', pauseAutoScrollBriefly, { passive: true });
            sheet.addEventListener('wheel', pauseAutoScrollBriefly, { passive: true });
            sheet.addEventListener('pointerdown', (e) => {
                pauseAutoScrollBriefly();
                this.cancelLineHoldTimer();
                if (!this.canOpenInlineTimingEdit()) return;
                const isPrimary = (e.pointerType === 'touch' || e.pointerType === 'pen') || e.button === 0;
                if (!isPrimary) return;
                const lineEl = (e.target && typeof e.target.closest === 'function') ? e.target.closest('[data-line-idx]') : null;
                if (!lineEl) return;
                const lineIdx = Number(lineEl.dataset.lineIdx);
                if (!Number.isInteger(lineIdx)) return;
                const startX = Number(e.clientX) || 0;
                const startY = Number(e.clientY) || 0;
                this._lineHold.pointerId = e.pointerId != null ? e.pointerId : null;
                this._lineHold.startX = startX;
                this._lineHold.startY = startY;
                this._lineHold.lineIdx = lineIdx;
                this._lineHold.timer = setTimeout(() => {
                    this._lineHold.timer = null;
                    if (!this.canOpenInlineTimingEdit()) return;
                    this._lineHold.suppressClickUntil = Date.now() + 350;
                    this.openLineTimingMenu(lineIdx, { clientX: startX, clientY: startY, lineEl });
                }, 450);
            }, { passive: true });
            sheet.addEventListener('pointermove', (e) => {
                if (!this._lineHold.timer) return;
                if (this._lineHold.pointerId != null && e.pointerId != null && e.pointerId !== this._lineHold.pointerId) return;
                const dx = (Number(e.clientX) || 0) - this._lineHold.startX;
                const dy = (Number(e.clientY) || 0) - this._lineHold.startY;
                if (Math.hypot(dx, dy) > 10) {
                    this.cancelLineHoldTimer();
                }
            }, { passive: true });
            sheet.addEventListener('pointerup', () => this.cancelLineHoldTimer(), { passive: true });
            sheet.addEventListener('pointercancel', () => this.cancelLineHoldTimer(), { passive: true });
            sheet.addEventListener('contextmenu', (e) => {
                const lineEl = (e.target && typeof e.target.closest === 'function') ? e.target.closest('[data-line-idx]') : null;
                if (!lineEl) return;
                if (!this.canOpenInlineTimingEdit()) return;
                const lineIdx = Number(lineEl.dataset.lineIdx);
                if (!Number.isInteger(lineIdx)) return;
                e.preventDefault();
                this.cancelLineHoldTimer();
                this.openLineTimingMenu(lineIdx, { clientX: e.clientX, clientY: e.clientY, lineEl });
            });
            sheet.addEventListener('scroll', () => {
                this.cancelLineHoldTimer();
                this.handleSheetScroll();
            }, { passive: true });
        }

        // Spacebar shortcut for Tap-to-Sync & Escape to close popovers/modals
        document.addEventListener('keydown', (e) => {
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

            const modal = document.getElementById('worshipStudioModal');
            if (modal && modal.classList.contains('active')) {
                if (e.code === 'Space' && this._studio.syncRecording) {
                    e.preventDefault();
                    this.stampNextSyncLine();
                } else if (e.key === 'Escape') {
                    const lineMenu = document.getElementById('wsLineTimingMenu');
                    const nudgeDock = document.getElementById('wsLineTimingNudgeDock');
                    const popover = document.getElementById('wsChordDiagramPopover');
                    if (lineMenu && lineMenu.style.display !== 'none') {
                        this.closeLineTimingMenu();
                    } else if (nudgeDock && nudgeDock.style.display !== 'none') {
                        this.closeInlineTimingNudgeDock();
                    } else if (popover && popover.style.display !== 'none') {
                        this.closeChordDiagramPopover();
                    } else if (this._studio.sidePanelOpen && typeof window !== 'undefined' && window.innerWidth < 900) {
                        this.closeToolsDrawer();
                    }
                }
                return;
            }
            if (e.key === 'Escape') {
                const offlineMgr = document.getElementById('worshipOfflineManagerModal');
                if (offlineMgr && offlineMgr.classList.contains('active')) {
                    this.closeOfflineManagerModal();
                    return;
                }
                if (this._openDetailSetlistId > 0) {
                    this.closeSetlistDetailModal();
                }
            }
        });
    },

    dispatchAction: function(action, el) {
        const d = el.dataset || {};
        switch (action) {
            case 'save-offline': return this.refreshOfflineBackup();
            case 'open-offline-manager': return this.openOfflineManagerModal();
            case 'close-offline-manager': return this.closeOfflineManagerModal();
            case 'download-setlist-audio': return this.downloadSetlistAudioOffline(Number(d.setlistId), d.mode || 'main');
            case 'cancel-offline-download': return this.cancelSetlistAudioDownload();
            case 'toggle-offline-pin': return this.toggleSetlistOfflinePin(Number(d.setlistId));
            case 'remove-setlist-audio': return this.removeSetlistOfflineAudio(Number(d.setlistId));
            case 'cleanup-past-offline': return this.cleanupPastOfflineAudio();
            case 'dismiss-offline-cleanup': {
                this._offlineCleanupDismissed = true;
                return this.renderOfflineCleanupBanner();
            }
            case 'clear-all-offline-audio': {
                return this.confirmAction(
                    'Clear all downloaded offline setlist audio packs? Your offline lyrics and chord charts will remain available.',
                    () => this.clearAllOfflineAudio()
                );
            }
            case 'open-lineup-modal': return this.openLineupModal(d.setlistId ? Number(d.setlistId) : null, d.prefillDate || '');
            case 'close-lineup-modal': return this.closeLineupModal();
            case 'open-song-modal': return this.openSongModal(d.songId ? Number(d.songId) : null, d.attachSetlistId ? Number(d.attachSetlistId) : 0);
            case 'close-song-modal': return this.closeSongModal();
            case 'open-import-modal': return this.openImportModal(d.setlistId ? Number(d.setlistId) : 0);
            case 'close-import-modal': return this.closeImportModal();
            case 'switch-subtab': return this.switchWorshipSubTab(d.tab);
            case 'filter-lineups': return this.setLineupFilter(d.lineupFilter, el);
            case 'lineup-page': return this.shiftLineupPage(Number(d.delta));
            case 'open-setlist-detail': return this.openSetlistDetailModal(Number(d.setlistId));
            case 'close-setlist-detail': return this.closeSetlistDetailModal();
            case 'filter-songs': return this.setSongFilter(d.songFilter, el);
            case 'cal-shift': return this.shiftCalendarMonth(Number(d.delta));
            case 'cal-select-day': return this.selectCalendarDay(d.date);
            case 'respond-assignment': return this.respondToAssignment(Number(d.assignmentId), d.status);
            case 'open-assign-modal': return this.openAssignModal(Number(d.setlistId));
            case 'close-assign-modal': return this.closeAssignModal();
            case 'pick-role-preset': return this.pickRolePreset(d.group, d.role, el);
            case 'submit-assignment': return this.submitAssignment(d.force === '1');
            case 'remove-assignment': return this.removeAssignment(Number(d.setlistId), Number(d.assignmentId));
            case 'open-picker-modal': return this.openAddSongToLineupModal(Number(d.setlistId));
            case 'close-picker-modal': return this.closeAddSongToLineupModal();
            case 'picker-add-song': return this.confirmAddSongToLineup(Number(d.songId));
            case 'picker-import-url': {
                const sid = Number(document.getElementById('wsAddSongLineupId').value) || 0;
                return this.openImportModal(sid);
            }
            case 'picker-create-manual': {
                const sid = Number(document.getElementById('wsAddSongLineupId').value) || 0;
                this.closeAddSongToLineupModal();
                return this.openSongModal(null, sid);
            }
            case 'play-playlist': return this.playLineupPlaylist(Number(d.setlistId), Number(d.index || 0));
            case 'open-studio-song': return this.openStudioForSong(Number(d.songId), d.overrideKey || '');
            case 'edit-song-override': return this.editLineupSongOverride(Number(d.setlistId), Number(d.mappingId));
            case 'move-lineup-song': return this.moveLineupSong(Number(d.setlistId), Number(d.mappingId), Number(d.dir));
            case 'remove-lineup-song': return this.removeSongFromLineup(Number(d.setlistId), Number(d.mappingId));
            case 'duplicate-setlist': return this.duplicateSetlist(Number(d.setlistId));
            case 'copy-setlist-gc': return this.copySetlistForMessenger(Number(d.setlistId));
            case 'notify-team': return this.notifyLineupTeam(Number(d.setlistId));
            case 'delete-lineup': return this.deleteLineup(Number(d.setlistId));
            case 'delete-comment': return this.deleteLineupComment(Number(d.setlistId), Number(d.commentId));
            case 'delete-blockout': return this.deleteBlockout(Number(d.blockoutId));
            case 'delete-song': return this.deleteSong(Number(d.songId));
            case 'switch-import-tab': return this.switchImportTab(d.tab);
            case 'fetch-chord-url': return this.fetchChordUrl();
            case 'convert-pasted-chords': return this.convertPastedChords();
            case 'insert-chord-tag': return this.insertChordTag((d.tag || '') + '\n');
            case 'auto-convert-edit': return this.autoConvertEditBox();
            case 'insert-sample-chordpro': return this.insertSampleChordPro();
            case 'delete-media-slot': return this.deleteMediaSlot(Number(d.songId), d.slot);
            // FOG Stage Player actions
            case 'studio-view': return this.setStudioView(d.view);
            case 'toggle-view-expand': return this.toggleViewSwitcherExpand();
            case 'focus-md-cues': return this.openToolsDrawer('md');
            case 'toggle-stage-dark': return this.toggleDarkStageMode();
            case 'toggle-safety-menu': return this.toggleSafetyMenu();
            case 'toggle-follower-sync': return this.toggleFollowerSync();
            case 'close-studio': return this.closeStudio();
            case 'jump-section': return this.handleRegionPadTap(Number(d.regionIdx != null ? d.regionIdx : d.sectionIdx));
            case 'jump-region-now': return this.jumpToRegionNow(Number(d.regionIdx));
            case 'cancel-armed-region': return this.cancelArmedRegion();
            case 'arm-region-md': return this.handleRegionPadTap(Number(d.regionIdx));
            case 'close-chord-popover': return this.closeChordDiagramPopover();
            case 'deck-toggle-play': return this.deckTogglePlay();
            case 'deck-stop': return this.deckStop();
            case 'studio-prev': return this.studioPrevSong();
            case 'studio-next': return this.studioNextSong();
            case 'toggle-loop-song': return this.toggleLoopSong();
            case 'toggle-autoplay': return this.toggleAutoplay();
            case 'studio-transpose': return this.transposeStudio(Number(d.delta));
            case 'studio-reset-transpose': return this.resetStudioTranspose();
            case 'studio-font': return this.adjustStudioFont(Number(d.delta));
            case 'toggle-autoscroll': return this.toggleAutoScroll();
            case 'scroll-speed-step': return this.stepScrollSpeed(Number(d.delta));
            case 'sync-offset-step': return this.stepSyncOffset(Number(d.delta));
            case 'sync-offset-reset': return this.setSyncOffset(0);
            case 'switch-side-tab': return this.switchSideTab(d.sideTab);
            case 'toggle-tools-drawer': return this.toggleToolsDrawer();
            case 'close-tools-drawer': return this.closeToolsDrawer();
            case 'toggle-metronome': return this.toggleStudioMetronome();
            case 'toggle-youtube': return this.toggleStudioYoutube();
            case 'open-studio-pdf': return this.openStudioPdf();
            case 'edit-studio-song': return this.editCurrentStudioSong();
            case 'deck-pitch': return this.shiftDeckSemitones(Number(d.delta));
            case 'deck-loop-mark': return this.markLoopPoint(d.point);
            case 'deck-loop-toggle': return this.toggleDeckLoop();
            case 'stem-mute': return this.toggleStemMute(d.slot);
            case 'stem-solo': return this.toggleStemSolo(d.slot);
            case 'mixer-reset': return this.resetStemsMixer();
            case 'mixer-clear-solo': return this.clearStemsSolo();
            case 'retry-audio-load': return this.retryAudioLoad();
            case 'test-md-cue': return this.testMdCueTrack();
            // Queue actions
            case 'queue-select': return this.playQueueIndex(Number(d.queueIdx));
            case 'queue-move': return this.moveQueueItem(Number(d.queueIdx), Number(d.dir));
            case 'queue-remove': return this.removeQueueItem(Number(d.queueIdx));
            case 'queue-toggle-adder': {
                this._studio.queueAdderOpen = !this._studio.queueAdderOpen;
                return this.renderQueuePanel();
            }
            case 'queue-add-next': return this.addSongToQueue(Number(d.songId), true);
            case 'queue-add-end': return this.addSongToQueue(Number(d.songId), false);
            // Regions Editor actions
            case 'reg-set-playhead': return this.setRegionBoundToPlayhead(Number(d.regionIdx), d.field);
            case 'reg-add': return this.addCustomRegion();
            case 'reg-delete': return this.deleteRegionAt(Number(d.regionIdx));
            case 'reg-autogen': return this.regenerateAutoRegions();
            case 'reg-save': return this.saveSongSyncSettings({ saveRegions: true });
            // Tap-to-Sync & Per-Line Timestamp Editor actions
            case 'sync-toggle': return this.toggleSyncRecorder();
            case 'sync-stamp-next': return this.stampNextSyncLine();
            case 'sync-undo': return this.undoLastSyncLine();
            case 'sync-restart': return this.restartSyncRecording();
            case 'sync-save': return this.saveSyncTimings();
            case 'sync-clear': return this.clearSyncTimings();
            case 'ts-nudge': return this.nudgeLineTimestamp(Number(d.lineIdx), Number(d.delta));
            case 'ts-stamp-now': return this.stampLineNow(Number(d.lineIdx));
            case 'ts-clear-line': return this.clearSingleLineTimestamp(Number(d.lineIdx));
            case 'ts-save-all': return this.saveSongSyncSettings({ saveTimings: true, saveOffset: true, saveSpeed: true });
            // On-Screen Line Timing Pop-Out & Floating Nudge Dock actions (V2.8)
            case 'open-inline-timing-nudge': return this.openInlineTimingNudgeDock(Number(d.lineIdx != null ? d.lineIdx : this._studio.inlineMenuLineIdx));
            case 'inline-menu-stamp-now': return this.stampLineFromInlineMenu(Number(d.lineIdx != null ? d.lineIdx : this._studio.inlineMenuLineIdx));
            case 'inline-menu-clear': return this.clearLineFromInlineMenu(Number(d.lineIdx != null ? d.lineIdx : this._studio.inlineMenuLineIdx));
            case 'close-inline-nudge': return this.closeInlineTimingNudgeDock();
            case 'inline-nudge-delta': return this.nudgeLineTiming(this._studio.inlineNudgeLineIdx, Number(d.delta));
            case 'inline-nudge-test': return this.testInlineTimingNudge();
            case 'inline-nudge-stamp-now': return this.stampInlineTimingNudgeNow();
            case 'inline-nudge-undo': return this.undoInlineTimingNudge();
            case 'inline-nudge-save': return this.saveInlineTimingNudge();
            // Live MD Phone Sync actions
            case 'start-live-md': return this.startLiveMdSession(Number(d.setlistId));
            case 'resume-live-md': return this.resumeLiveMdSession(Number(d.setlistId));
            case 'join-live-md': return this.joinLiveMdSession(Number(d.setlistId));
            case 'stop-live-md': return this.stopLiveMdSession(Number(d.setlistId), d.override === '1');
            case 'end-live-md': return this.endLiveMdSession();
            case 'leave-live-md': return this.leaveLiveMdSession();
            case 'send-live-cue': return this.broadcastLiveCue(d.cue || '');
            case 'close-fallback-player': return this.closePlayer();
            default: break;
        }
    },

    // ==========================================================================
    // OFFLINE LIVE PERFORMANCE CACHE (fog_worship_offline_v2)
    // ==========================================================================
    saveOfflineSnapshot: function(payload) {
        if (!payload) return;
        const savedAt = new Date().toISOString();
        try {
            localStorage.setItem(this.OFFLINE_CACHE_KEY, JSON.stringify({ savedAt, data: payload }));
            this._offlineSavedAt = savedAt;
        } catch (err) {
            console.warn('[Worship Hub] Offline cache write skipped:', err.message);
        }
        this.updateOfflineStatusPill();
    },

    readOfflineSnapshot: function() {
        try {
            const raw = localStorage.getItem(this.OFFLINE_CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.data) {
                this._offlineSavedAt = parsed.savedAt || null;
                return parsed;
            }
        } catch (_) {}
        return null;
    },

    updateCachedSongSyncLocal: function(songId, patch) {
        const sid = Number(songId);
        if (!sid || !patch) return;
        const applyPatch = (target) => {
            if (!target) return;
            if (Object.prototype.hasOwnProperty.call(patch, 'sync_timings')) target.sync_timings = patch.sync_timings;
            if (Object.prototype.hasOwnProperty.call(patch, 'audio_regions')) target.audio_regions = patch.audio_regions;
            if (Object.prototype.hasOwnProperty.call(patch, 'scroll_speed')) target.scroll_speed = patch.scroll_speed;
            if (Object.prototype.hasOwnProperty.call(patch, 'sync_offset')) target.sync_offset = patch.sync_offset;
        };
        (this._data.songs || []).forEach((s) => { if (Number(s.id) === sid) applyPatch(s); });
        (this._data.setlists || []).forEach((sl) => {
            (sl.songs || []).forEach((s) => { if (Number(s.song_id || s.id) === sid) applyPatch(s); });
        });
        if (this._studio.song && Number(this._studio.song.id) === sid) applyPatch(this._studio.song);
        if (this.currentSong && Number(this.currentSong.id) === sid) applyPatch(this.currentSong);
        if (this._data && Array.isArray(this._data.setlists)) {
            this.saveOfflineSnapshot(this._data);
        }
    },

    formatSavedTimeLabel: function(isoStr) {
        if (!isoStr) return '';
        try {
            const d = new Date(isoStr);
            if (Number.isNaN(d.getTime())) return '';
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } catch (_) {
            return '';
        }
    },

    updateOfflineStatusPill: function() {
        const pill = document.getElementById('wsOfflineStatusPill');
        if (!pill) return;
        const snap = this.readOfflineSnapshot();
        const cachedData = (this._data && Array.isArray(this._data.setlists) && this._data.setlists.length + (this._data.songs || []).length > 0)
            ? this._data
            : (snap && snap.data ? snap.data : null);
        const slCount = cachedData && Array.isArray(cachedData.setlists) ? cachedData.setlists.length : 0;
        const songCount = cachedData && Array.isArray(cachedData.songs) ? cachedData.songs.length : 0;
        const countLabel = `${slCount} Setlist${slCount === 1 ? '' : 's'}, ${songCount} Song${songCount === 1 ? '' : 's'}`;
        const tLabel = this.formatSavedTimeLabel(this._offlineSavedAt);
        const navOffline = (typeof navigator !== 'undefined' && navigator.onLine === false)
            || (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly');
        const audioSummary = this.getOfflineAudioSummary();
        const hasAudioPacks = audioSummary.count > 0;
        const audioLabel = hasAudioPacks
            ? `${audioSummary.count} Setlist${audioSummary.count === 1 ? '' : 's'} \u00B7 ${this.formatBytes(audioSummary.totalBytes)} Audio`
            : '';

        if (this._isOffline || navOffline) {
            pill.classList.add('is-offline');
            if (hasAudioPacks) {
                pill.innerText = `Offline Mode \u00B7 ${audioLabel}`;
            } else {
                pill.innerText = cachedData
                    ? `Offline Mode \u00B7 Cached ${countLabel}`
                    : 'Offline Mode \u00B7 No Cache Yet';
            }
        } else {
            pill.classList.remove('is-offline');
            if (hasAudioPacks) {
                pill.innerText = `Offline Ready \u00B7 ${audioLabel}`;
            } else {
                pill.innerText = cachedData
                    ? `Offline Ready \u00B7 ${countLabel}${tLabel ? ' (' + tLabel + ')' : ''}`
                    : 'Offline Ready';
            }
        }
    },

    // ==========================================================================
    // OFFLINE SETLIST AUDIO PACK MANAGER & SMART CLEANUP (V2.7)
    // ==========================================================================
    showWorshipToast: function(text) {
        if (!text) return;
        const studioModal = document.getElementById('worshipStudioModal');
        if (studioModal && studioModal.classList.contains('active')) {
            this.showLiveCueToast(text);
            return;
        }
        const el = document.getElementById('wsHubToast');
        if (!el) return;
        el.innerText = text;
        el.style.display = 'block';
        if (this._hubToastTimer) clearTimeout(this._hubToastTimer);
        this._hubToastTimer = setTimeout(() => {
            el.style.display = 'none';
            this._hubToastTimer = null;
        }, 4200);
        if (this._hubToastTimer && typeof this._hubToastTimer.unref === 'function') {
            this._hubToastTimer.unref();
        }
    },

    formatBytes: function(bytes) {
        const b = Number(bytes);
        if (!Number.isFinite(b) || b <= 0) return '0 KB';
        if (b < 1024 * 1024) {
            const kb = Math.max(1, Math.round(b / 1024));
            return `${kb} KB`;
        }
        if (b < 1024 * 1024 * 1024) {
            return `${(b / (1024 * 1024)).toFixed(1)} MB`;
        }
        return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    },

    normalizeOfflineAudioUrl: function(rawUrl) {
        if (!rawUrl) return '';
        const str = String(rawUrl).trim();
        if (!str) return '';
        const candidate = (str.startsWith('/') || /^https?:\/\//i.test(str))
            ? str
            : `/api/worship/v2/media/${str}`;
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.normalizeMediaCacheUrl === 'function') {
            return window.WorshipAudioEngine.normalizeMediaCacheUrl(candidate);
        }
        return candidate;
    },

    readOfflineAudioMeta: function() {
        const empty = { version: 1, setlists: {} };
        try {
            if (typeof localStorage === 'undefined') return empty;
            const raw = localStorage.getItem(this.WORSHIP_OFFLINE_AUDIO_META_KEY);
            if (!raw) return empty;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || !parsed.setlists || typeof parsed.setlists !== 'object') {
                return empty;
            }
            return { version: 1, setlists: parsed.setlists };
        } catch (_) {
            return empty;
        }
    },

    writeOfflineAudioMeta: function(meta) {
        const clean = {
            version: 1,
            setlists: (meta && meta.setlists && typeof meta.setlists === 'object') ? meta.setlists : {}
        };
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(this.WORSHIP_OFFLINE_AUDIO_META_KEY, JSON.stringify(clean));
            }
        } catch (err) {
            console.warn('[Worship Hub] Offline audio metadata write skipped:', err.message);
        }
        return clean;
    },

    getOfflineAudioSetlistMeta: function(setlistId) {
        const sid = String(setlistId || '');
        if (!sid) return null;
        const meta = this.readOfflineAudioMeta();
        return meta.setlists[sid] || null;
    },

    resolveSongRecordForAudio: function(songEntry) {
        if (!songEntry) return null;
        const sid = Number(songEntry.song_id || songEntry.id);
        const master = sid ? (this._data.songs || []).find((x) => Number(x.id) === sid) : null;
        return master ? { ...master, ...songEntry } : songEntry;
    },

    setlistHasStemsOrUtility: function(setlistOrId) {
        const sl = (typeof setlistOrId === 'object' && setlistOrId)
            ? setlistOrId
            : (this._data.setlists || []).find((x) => Number(x.id) === Number(setlistOrId));
        if (!sl || !Array.isArray(sl.songs)) return false;
        const cols = [
            'stem_vocals_path', 'stem_drums_path', 'stem_bass_path',
            'stem_guitar_path', 'stem_piano_path', 'stem_other_path',
            'stem_click_path', 'stem_cue_path'
        ];
        return sl.songs.some((rawSong) => {
            const s = this.resolveSongRecordForAudio(rawSong);
            return Boolean(s && cols.some((c) => Boolean(s[c])));
        });
    },

    getSetlistAudioUrls: function(setlistOrId, mode) {
        const sl = (typeof setlistOrId === 'object' && setlistOrId)
            ? setlistOrId
            : (this._data.setlists || []).find((x) => Number(x.id) === Number(setlistOrId));
        if (!sl || !Array.isArray(sl.songs)) return [];

        const targetMode = mode === 'all' ? 'all' : 'main';
        const stemCols = [
            'stem_vocals_path', 'stem_drums_path', 'stem_bass_path',
            'stem_guitar_path', 'stem_piano_path', 'stem_other_path',
            'stem_click_path', 'stem_cue_path'
        ];
        const urls = [];
        const seen = new Set();
        const addUrl = (raw) => {
            const norm = this.normalizeOfflineAudioUrl(raw);
            if (norm && !seen.has(norm)) {
                seen.add(norm);
                urls.push(norm);
            }
        };

        sl.songs.forEach((rawSong) => {
            const s = this.resolveSongRecordForAudio(rawSong);
            if (!s) return;
            if (targetMode === 'all') {
                if (s.local_audio_path) addUrl(s.local_audio_path);
                stemCols.forEach((col) => { if (s[col]) addUrl(s[col]); });
            } else {
                if (s.local_audio_path) {
                    addUrl(s.local_audio_path);
                } else {
                    // Fallback to available stems when song has stems only and no local_audio_path
                    stemCols.forEach((col) => { if (s[col]) addUrl(s[col]); });
                }
            }
        });

        return urls;
    },

    isSetlistPast: function(setlistMeta, todayYmd) {
        if (!setlistMeta) return false;
        const rawDate = String(setlistMeta.scheduledDate || setlistMeta.scheduled_date || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return false;
        const today = (todayYmd && /^\d{4}-\d{2}-\d{2}$/.test(String(todayYmd)))
            ? String(todayYmd)
            : this.todayYMD();
        return rawDate < today;
    },

    getPastCleanableOfflineSetlists: function(todayYmd) {
        const meta = this.readOfflineAudioMeta();
        return Object.values(meta.setlists || {}).filter((entry) => (
            entry && this.isSetlistPast(entry, todayYmd) && !entry.pinned
        ));
    },

    computeUniqueOfflineBytes: function(entries) {
        const uniqueUrlBytes = new Map();
        (entries || []).forEach((entry) => {
            if (!entry) return;
            const urls = Array.isArray(entry.urls) ? entry.urls : [];
            const map = entry.urlBytes && typeof entry.urlBytes === 'object' ? entry.urlBytes : {};
            if (urls.length === 0 && Number(entry.totalBytes) > 0) {
                uniqueUrlBytes.set(`__setlist_${entry.setlistId}`, Number(entry.totalBytes));
                return;
            }
            urls.forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (!norm) return;
                const b = Number(map[norm] || map[u] || 0);
                if (!uniqueUrlBytes.has(norm) || b > uniqueUrlBytes.get(norm)) {
                    uniqueUrlBytes.set(norm, Math.max(0, b));
                }
            });
        });
        let total = 0;
        uniqueUrlBytes.forEach((v) => { total += v; });
        return total;
    },

    getOfflineAudioSummary: function(todayYmd) {
        const meta = this.readOfflineAudioMeta();
        const entries = Object.values(meta.setlists || {}).filter(Boolean);
        const pastEntries = entries.filter((e) => this.isSetlistPast(e, todayYmd) && !e.pinned);
        const keptEntries = entries.filter((e) => !(this.isSetlistPast(e, todayYmd) && !e.pinned));
        const keptUrls = new Set();
        keptEntries.forEach((e) => {
            (e.urls || []).forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (norm) keptUrls.add(norm);
            });
        });
        const reclaimableMap = new Map();
        pastEntries.forEach((e) => {
            const uMap = e.urlBytes && typeof e.urlBytes === 'object' ? e.urlBytes : {};
            (e.urls || []).forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (!norm || keptUrls.has(norm)) return;
                const b = Number(uMap[norm] || uMap[u] || 0);
                if (!reclaimableMap.has(norm) || b > reclaimableMap.get(norm)) {
                    reclaimableMap.set(norm, Math.max(0, b));
                }
            });
        });
        let pastReclaimableBytes = 0;
        reclaimableMap.forEach((v) => { pastReclaimableBytes += v; });
        if (pastReclaimableBytes === 0 && pastEntries.length > 0 && keptEntries.length === 0) {
            pastReclaimableBytes = pastEntries.reduce((acc, e) => acc + (Number(e.totalBytes) || 0), 0);
        }
        return {
            count: entries.length,
            totalBytes: this.computeUniqueOfflineBytes(entries),
            pastCount: pastEntries.length,
            pastBytes: pastReclaimableBytes,
            entries
        };
    },

    refreshOfflineAudioUi: function() {
        this.updateOfflineStatusPill();
        this.renderOfflineCleanupBanner();
        if (this._loaded) this.renderLineups();
        if (this._openDetailSetlistId > 0) this.renderSetlistDetailModal(this._openDetailSetlistId);
        const mgrModal = document.getElementById('worshipOfflineManagerModal');
        if (mgrModal && mgrModal.classList.contains('active')) {
            this.renderOfflineManagerModal();
        }
    },

    cancelSetlistAudioDownload: function() {
        if (this._offlineAudioDownload && this._offlineAudioDownload.controller) {
            try { this._offlineAudioDownload.controller.abort(); } catch (_) {}
        }
    },

    downloadSetlistAudioOffline: async function(setlistId, mode) {
        const sid = Number(setlistId);
        const packMode = mode === 'all' ? 'all' : 'main';
        if (!sid) return { ok: false, error: 'Invalid setlist ID.' };
        const navOffline = (typeof navigator !== 'undefined' && navigator.onLine === false)
            || (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly');
        if (this._isOffline || navOffline) {
            this.showWorshipToast('Reconnect to download offline audio packs.');
            return { ok: false, error: 'Offline' };
        }
        if (!window.WorshipAudioEngine || typeof window.WorshipAudioEngine.cacheAudioUrl !== 'function') {
            this.showWorshipToast('Offline audio engine unavailable.');
            return { ok: false, error: 'Engine unavailable' };
        }

        const sl = (this._data.setlists || []).find((x) => Number(x.id) === sid);
        if (!sl) return { ok: false, error: 'Setlist not found.' };

        // Guarantee text setlist & chords snapshot is saved before caching audio
        if (this._data && Array.isArray(this._data.setlists)) {
            this.saveOfflineSnapshot(this._data);
        }

        const urls = this.getSetlistAudioUrls(sl, packMode);
        if (urls.length === 0) {
            this.showWorshipToast('No uploaded audio tracks found in this setlist.');
            return { ok: false, error: 'No audio tracks in setlist.' };
        }

        if (this._offlineAudioDownload.active) {
            this.cancelSetlistAudioDownload();
        }

        const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        this._offlineAudioDownload = {
            active: true,
            setlistId: sid,
            mode: packMode,
            done: 0,
            total: urls.length,
            bytes: 0,
            controller
        };
        this.refreshOfflineAudioUi();

        const savedUrls = [];
        const failedUrls = [];
        const urlBytes = {};
        let totalBytes = 0;
        let aborted = false;

        try {
            for (let i = 0; i < urls.length; i++) {
                if (controller && controller.signal && controller.signal.aborted) {
                    aborted = true;
                    break;
                }
                const url = urls[i];
                const res = await window.WorshipAudioEngine.cacheAudioUrl(url, {
                    signal: controller ? controller.signal : undefined
                });
                if (res && res.aborted) {
                    aborted = true;
                    break;
                }
                if (res && res.ok) {
                    const norm = res.url || url;
                    const b = Math.max(0, Number(res.bytes) || 0);
                    savedUrls.push(norm);
                    urlBytes[norm] = b;
                    totalBytes += b;
                } else {
                    failedUrls.push(url);
                }
                this._offlineAudioDownload.done = i + 1;
                this._offlineAudioDownload.bytes = totalBytes;
                if (this._openDetailSetlistId === sid) {
                    this.renderSetlistDetailModal(sid);
                }
            }
        } finally {
            this._offlineAudioDownload = {
                active: false,
                setlistId: 0,
                mode: 'main',
                done: 0,
                total: 0,
                bytes: 0,
                controller: null
            };
        }

        if (aborted) {
            this.refreshOfflineAudioUi();
            this.showWorshipToast('Offline audio download cancelled.');
            return { ok: false, aborted: true };
        }

        if (savedUrls.length === 0) {
            this.refreshOfflineAudioUi();
            this.showWorshipToast('Could not save offline audio tracks. Check your connection and try again.');
            return { ok: false, error: 'All downloads failed.', failedUrls };
        }

        const meta = this.readOfflineAudioMeta();
        const prev = meta.setlists[String(sid)];
        const entry = {
            setlistId: sid,
            name: sl.name || `Setlist #${sid}`,
            scheduledDate: sl.scheduled_date || '',
            mode: packMode,
            savedAt: new Date().toISOString(),
            songIds: Array.from(new Set((sl.songs || []).map((s) => Number(s.song_id || s.id)).filter(Boolean))),
            urls: savedUrls,
            urlBytes,
            totalBytes,
            pinned: Boolean(prev && prev.pinned)
        };
        meta.setlists[String(sid)] = entry;
        this.writeOfflineAudioMeta(meta);
        this.refreshOfflineAudioUi();

        const toastMsg = failedUrls.length > 0
            ? `Saved offline: ${savedUrls.length} track${savedUrls.length === 1 ? '' : 's'} (${this.formatBytes(totalBytes)}) · ${failedUrls.length} skipped`
            : `Saved offline: ${savedUrls.length} track${savedUrls.length === 1 ? '' : 's'} (${this.formatBytes(totalBytes)})`;
        this.showWorshipToast(toastMsg);
        return { ok: true, savedCount: savedUrls.length, failedCount: failedUrls.length, totalBytes, entry };
    },

    toggleSetlistOfflinePin: function(setlistId) {
        const sid = String(setlistId || '');
        const meta = this.readOfflineAudioMeta();
        const entry = meta.setlists[sid];
        if (!entry) return false;
        entry.pinned = !entry.pinned;
        this.writeOfflineAudioMeta(meta);
        this.refreshOfflineAudioUi();
        this.showWorshipToast(entry.pinned
            ? `"${entry.name}" marked Keep Longer (protected from past cleanup).`
            : `"${entry.name}" unpinned.`);
        return entry.pinned;
    },

    removeSetlistOfflineAudio: async function(setlistId) {
        const sid = String(setlistId || '');
        const meta = this.readOfflineAudioMeta();
        const target = meta.setlists[sid];
        if (!target) return { ok: false, deletedUrls: [], freedBytes: 0 };

        delete meta.setlists[sid];

        // Deduplicated safe cleanup: NEVER delete an audio URL still used by another saved setlist
        const stillNeeded = new Set();
        Object.values(meta.setlists).forEach((other) => {
            if (!other || !Array.isArray(other.urls)) return;
            other.urls.forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (norm) stillNeeded.add(norm);
            });
        });

        const urlsToDelete = [];
        let freedBytes = 0;
        const uMap = target.urlBytes && typeof target.urlBytes === 'object' ? target.urlBytes : {};
        (target.urls || []).forEach((u) => {
            const norm = this.normalizeOfflineAudioUrl(u);
            if (!norm || stillNeeded.has(norm)) return;
            if (!urlsToDelete.includes(norm)) {
                urlsToDelete.push(norm);
                freedBytes += Math.max(0, Number(uMap[norm] || uMap[u] || 0));
            }
        });

        if (urlsToDelete.length > 0 && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.deleteCachedAudioUrls === 'function') {
            await window.WorshipAudioEngine.deleteCachedAudioUrls(urlsToDelete);
        }

        this.writeOfflineAudioMeta(meta);
        this.refreshOfflineAudioUi();
        this.showWorshipToast(freedBytes > 0
            ? `Removed offline audio for "${target.name}" \u00B7 Freed ${this.formatBytes(freedBytes)}`
            : `Removed "${target.name}" from offline audio packs.`);
        return {
            ok: true,
            deletedUrls: urlsToDelete,
            preservedCount: Math.max(0, (target.urls || []).length - urlsToDelete.length),
            freedBytes
        };
    },

    cleanupPastOfflineAudio: async function(todayYmd) {
        const cleanable = this.getPastCleanableOfflineSetlists(todayYmd);
        if (cleanable.length === 0) {
            this.showWorshipToast('No completed unpinned setlists to clean up.');
            return { ok: true, removedCount: 0, deletedUrls: [], freedBytes: 0 };
        }

        const meta = this.readOfflineAudioMeta();
        const removedIds = new Set(cleanable.map((e) => String(e.setlistId)));
        removedIds.forEach((idKey) => { delete meta.setlists[idKey]; });

        // Deduplicated safe cleanup: preserve tracks shared with upcoming or pinned setlists
        const stillNeeded = new Set();
        Object.values(meta.setlists).forEach((kept) => {
            if (!kept || !Array.isArray(kept.urls)) return;
            kept.urls.forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (norm) stillNeeded.add(norm);
            });
        });

        const deleteBytesMap = new Map();
        cleanable.forEach((entry) => {
            const uMap = entry.urlBytes && typeof entry.urlBytes === 'object' ? entry.urlBytes : {};
            (entry.urls || []).forEach((u) => {
                const norm = this.normalizeOfflineAudioUrl(u);
                if (!norm || stillNeeded.has(norm)) return;
                const b = Math.max(0, Number(uMap[norm] || uMap[u] || 0));
                if (!deleteBytesMap.has(norm) || b > deleteBytesMap.get(norm)) {
                    deleteBytesMap.set(norm, b);
                }
            });
        });

        const urlsToDelete = Array.from(deleteBytesMap.keys());
        let freedBytes = 0;
        deleteBytesMap.forEach((v) => { freedBytes += v; });

        if (urlsToDelete.length > 0 && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.deleteCachedAudioUrls === 'function') {
            await window.WorshipAudioEngine.deleteCachedAudioUrls(urlsToDelete);
        }

        this.writeOfflineAudioMeta(meta);
        this.refreshOfflineAudioUi();
        this.showWorshipToast(`Cleaned up ${cleanable.length} past setlist${cleanable.length === 1 ? '' : 's'} \u00B7 Freed ${this.formatBytes(freedBytes)}`);
        return { ok: true, removedCount: cleanable.length, deletedUrls: urlsToDelete, freedBytes };
    },

    clearAllOfflineAudio: async function() {
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.clearAllOfflineAudioCache === 'function') {
            await window.WorshipAudioEngine.clearAllOfflineAudioCache();
        }
        // Reset audio pack metadata ONLY; keep lightweight text/chords cache (fog_worship_offline_v2) intact!
        this.writeOfflineAudioMeta({ version: 1, setlists: {} });
        this.refreshOfflineAudioUi();
        this.showWorshipToast('Cleared all offline audio packs. Lyrics and chord charts remain available offline.');
        return { ok: true };
    },

    renderOfflineCleanupBanner: function() {
        const banner = document.getElementById('wsOfflineCleanupBanner');
        if (!banner) return;
        const past = this.getPastCleanableOfflineSetlists();
        if (past.length === 0 || this._offlineCleanupDismissed) {
            banner.style.display = 'none';
            banner.innerHTML = '';
            return;
        }
        const summary = this.getOfflineAudioSummary();
        const count = past.length;
        const sizeText = this.formatBytes(summary.pastBytes);
        banner.style.display = 'flex';
        banner.innerHTML = `
            <div class="ws-offline-cleanup-copy">
                ${this.renderIcon('storage')}
                <span>${count} completed setlist${count === 1 ? '' : 's'} saved offline (${this.esc(sizeText)}). Free up phone storage or mark ${count === 1 ? 'it' : 'them'} Keep Longer.</span>
            </div>
            <div class="ws-offline-cleanup-actions">
                <button type="button" class="btn btn-primary btn-sm" data-action="cleanup-past-offline">Clean Up Past</button>
                <button type="button" class="btn btn-outline btn-sm" data-action="open-offline-manager">Manage Storage</button>
                <button type="button" class="ws-mini-btn" data-action="dismiss-offline-cleanup">Later</button>
            </div>
        `;
    },

    openOfflineManagerModal: function() {
        this.renderOfflineManagerModal();
        const modal = document.getElementById('worshipOfflineManagerModal');
        if (modal) modal.classList.add('active');
    },

    closeOfflineManagerModal: function() {
        const modal = document.getElementById('worshipOfflineManagerModal');
        if (modal) modal.classList.remove('active');
    },

    renderOfflineManagerModal: function() {
        const body = document.getElementById('wsOfflineManagerBody');
        if (!body) return;
        const summary = this.getOfflineAudioSummary();
        const entries = summary.entries.slice().sort((a, b) => {
            const aPast = this.isSetlistPast(a) && !a.pinned ? 0 : (a.pinned ? 2 : 1);
            const bPast = this.isSetlistPast(b) && !b.pinned ? 0 : (b.pinned ? 2 : 1);
            if (aPast !== bPast) return aPast - bPast;
            return String(a.scheduledDate || '9999-99-99').localeCompare(String(b.scheduledDate || '9999-99-99'));
        });

        const listHtml = entries.length === 0
            ? `<div style="text-align:center; padding:22px 12px; color:var(--text-muted); font-size:0.84rem;">No setlist audio packs downloaded yet. Open any Setlist &rarr; tap <strong>Download Full Mix</strong> or <strong>Download 8-Track Stems</strong> for 100% offline playback.</div>`
            : `<div class="ws-offline-mgr-list">${entries.map((entry) => {
                const isPast = this.isSetlistPast(entry);
                const rowCls = entry.pinned ? 'is-pinned' : (isPast ? 'is-past' : 'is-upcoming');
                const pillCls = entry.pinned ? 'is-pinned' : (isPast ? 'is-past' : 'is-upcoming');
                const pillLabel = entry.pinned ? 'Pinned \u00B7 Keep Longer' : (isPast ? 'Past / Done' : 'Upcoming');
                const modeLabel = entry.mode === 'all' ? '8-Track Stems' : 'Full Mix';
                const trackCount = Array.isArray(entry.urls) ? entry.urls.length : 0;
                return `
                    <div class="ws-offline-mgr-row ${rowCls}">
                        <div class="ws-offline-mgr-meta">
                            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                <strong style="font-size:0.9rem;">${this.esc(entry.name || 'Setlist')}</strong>
                                <span class="ws-offline-status-pill ${pillCls}">${this.esc(pillLabel)}</span>
                            </div>
                            <div style="font-size:0.76rem; color:#6B655F;">
                                ${this.esc(entry.scheduledDate || 'Date TBA')} &middot; ${this.esc(modeLabel)} &middot; ${trackCount} track${trackCount === 1 ? '' : 's'} &middot; <strong>${this.esc(this.formatBytes(entry.totalBytes))}</strong>
                            </div>
                        </div>
                        <div class="ws-offline-mgr-actions">
                            <button type="button" class="ws-mini-btn ${entry.pinned ? 'studio' : ''}" data-action="toggle-offline-pin" data-setlist-id="${Number(entry.setlistId)}">${this.renderIcon('pin')}<span>${entry.pinned ? 'Pinned' : 'Keep Longer'}</span></button>
                            <button type="button" class="ws-mini-btn danger" data-action="remove-setlist-audio" data-setlist-id="${Number(entry.setlistId)}">${this.renderIcon('trash')}<span>Delete</span></button>
                        </div>
                    </div>
                `;
            }).join('')}</div>`;

        body.innerHTML = `
            <div class="ws-offline-summary-grid">
                <div class="ws-offline-stat-card">
                    <div class="ws-offline-stat-val">${this.esc(this.formatBytes(summary.totalBytes))}</div>
                    <div class="ws-offline-stat-lbl">Total Audio Used</div>
                </div>
                <div class="ws-offline-stat-card">
                    <div class="ws-offline-stat-val">${summary.count}</div>
                    <div class="ws-offline-stat-lbl">Saved Setlists</div>
                </div>
                <div class="ws-offline-stat-card">
                    <div class="ws-offline-stat-val">${summary.pastCount}</div>
                    <div class="ws-offline-stat-lbl">Past / Cleanable</div>
                </div>
            </div>
            <div class="ws-offline-note">
                Clearing offline audio frees device storage while keeping your setlists, lyrics, and chord charts available offline.
            </div>
            ${listHtml}
            <div class="ws-offline-mgr-footer">
                <button type="button" class="btn btn-primary btn-sm" data-action="cleanup-past-offline" ${summary.pastCount === 0 ? 'disabled' : ''}>Clean Up Past Setlists${summary.pastCount > 0 ? ` (${summary.pastCount})` : ''}</button>
                <button type="button" class="btn btn-danger btn-sm" data-action="clear-all-offline-audio" ${summary.count === 0 ? 'disabled' : ''}>Clear All Audio</button>
            </div>
        `;
    },

    buildSetlistOfflinePackBarHtml: function(l) {
        const sid = Number(l.id);
        const dl = this._offlineAudioDownload;
        const isDownloadingThis = Boolean(dl && dl.active && Number(dl.setlistId) === sid);
        const offlineEntry = this.getOfflineAudioSetlistMeta(sid);
        const mainUrls = this.getSetlistAudioUrls(l, 'main');
        const hasStems = this.setlistHasStemsOrUtility(l);
        const navOffline = (typeof navigator !== 'undefined' && navigator.onLine === false)
            || (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly');
        const isOfflineNow = Boolean(this._isOffline || navOffline);

        if (isDownloadingThis) {
            const pct = dl.total > 0 ? Math.min(100, Math.round((dl.done / dl.total) * 100)) : 0;
            return `
                <div class="ws-offline-pack-bar is-downloading">
                    <div class="ws-offline-pack-info">
                        <div class="ws-offline-pack-title">${this.renderIcon('download')}<span>Downloading ${dl.done} / ${dl.total} tracks...</span></div>
                        <div class="ws-offline-pack-sub">Saved ${this.esc(this.formatBytes(dl.bytes))} so far</div>
                        <div class="ws-offline-progress-track"><div class="ws-offline-progress-fill" style="width:${pct}%;"></div></div>
                    </div>
                    <div class="ws-offline-pack-actions">
                        <button type="button" class="ws-mini-btn danger" data-action="cancel-offline-download">Cancel</button>
                    </div>
                </div>
            `;
        }

        if (offlineEntry) {
            const modeLabel = offlineEntry.mode === 'all' ? '8-Track Stems' : 'Full Mix';
            const trackCount = Array.isArray(offlineEntry.urls) ? offlineEntry.urls.length : 0;
            return `
                <div class="ws-offline-pack-bar is-saved">
                    <div class="ws-offline-pack-info">
                        <div class="ws-offline-pack-title">${this.renderIcon('check')}<span>Saved Offline &middot; ${this.esc(modeLabel)} &middot; ${this.esc(this.formatBytes(offlineEntry.totalBytes))}</span></div>
                        <div class="ws-offline-pack-sub">${trackCount} audio track${trackCount === 1 ? '' : 's'} cached on this device${offlineEntry.pinned ? ' &middot; Pinned (Keep Longer)' : ''}</div>
                    </div>
                    <div class="ws-offline-pack-actions">
                        <button type="button" class="ws-mini-btn ${offlineEntry.pinned ? 'studio' : ''}" data-action="toggle-offline-pin" data-setlist-id="${sid}">${this.renderIcon('pin')}<span>${offlineEntry.pinned ? 'Pinned' : 'Keep Longer'}</span></button>
                        <button type="button" class="ws-mini-btn" data-action="download-setlist-audio" data-setlist-id="${sid}" data-mode="${this.esc(offlineEntry.mode || 'main')}" ${isOfflineNow ? 'disabled' : ''}>${this.renderIcon('refresh')}<span>Refresh</span></button>
                        <button type="button" class="ws-mini-btn danger" data-action="remove-setlist-audio" data-setlist-id="${sid}">${this.renderIcon('trash')}<span>Remove Audio</span></button>
                    </div>
                </div>
            `;
        }

        if (mainUrls.length === 0) {
            return `
                <div class="ws-offline-pack-bar">
                    <div class="ws-offline-pack-info">
                        <div class="ws-offline-pack-title">${this.renderIcon('download')}<span>Offline Audio Pack</span></div>
                        <div class="ws-offline-pack-sub">No uploaded audio tracks in this setlist yet. Chords and lyrics are saved offline automatically.</div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="ws-offline-pack-bar">
                <div class="ws-offline-pack-info">
                    <div class="ws-offline-pack-title">${this.renderIcon('download')}<span>Offline Audio Pack</span></div>
                    <div class="ws-offline-pack-sub">${isOfflineNow ? 'Reconnect to download audio tracks for offline stage playback.' : 'Save tracks to this device for Airplane Mode and zero mobile data on stage.'}</div>
                </div>
                <div class="ws-offline-pack-actions">
                    <button type="button" class="ws-mini-btn play" data-action="download-setlist-audio" data-setlist-id="${sid}" data-mode="main" ${isOfflineNow ? 'disabled' : ''}>${this.renderIcon('download')}<span>Download Full Mix</span></button>
                    ${hasStems ? `<button type="button" class="ws-mini-btn studio" data-action="download-setlist-audio" data-setlist-id="${sid}" data-mode="all" ${isOfflineNow ? 'disabled' : ''}>${this.renderIcon('sliders')}<span>Download 8-Track Stems</span></button>` : ''}
                </div>
            </div>
        `;
    },

    refreshOfflineBackup: async function() {
        const btn = document.getElementById('wsSaveOfflineBtn');
        if (btn) { btn.disabled = true; btn.innerHTML = `${this.renderIcon('refresh')}<span>Saving...</span>`; }
        try {
            await this.loadModule();
            if (!this._isOffline && this._data && Array.isArray(this._data.setlists)) {
                this.saveOfflineSnapshot(this._data);
            }
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = `${this.renderIcon('refresh')}<span>Save Offline</span>`; }
        }
    },

    switchWorshipSubTab: function(tab) {
        ['setlists', 'calendar', 'library'].forEach((t) => {
            const cap = t.charAt(0).toUpperCase() + t.slice(1);
            const panel = document.getElementById('subTabWorship' + cap);
            const btn = document.getElementById('btnSubWorship' + cap);
            if (panel) {
                panel.style.display = (t === tab) ? 'block' : 'none';
                panel.classList.toggle('active', t === tab);
            }
            if (btn) btn.classList.toggle('active', t === tab);
        });
        if (tab === 'setlists') this.renderLineups();
        if (tab === 'calendar') this.renderCalendar();
        if (tab === 'library') this.renderSongs();
    },

    loadModule: async function() {
        if (this._loadInFlight) return this._loadInFlight;
        const run = async () => {
            const isOfflineEnv = (typeof navigator !== 'undefined' && navigator.onLine === false)
                || (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly');

            let resp = null;
            if (!isOfflineEnv) {
                try {
                    resp = await this.api('/api/worship/v2/bootstrap');
                } catch (_err) {
                    resp = { ok: false, status: 0, data: null, networkError: true };
                }
            }

            // Fall back immediately to fog_worship_offline_v2 on BOTH thrown errors AND synthetic 503 / non-OK / invalid payload
            if (!resp || !resp.ok || !resp.data || !Array.isArray(resp.data.setlists)) {
                const snap = this.readOfflineSnapshot();
                if (snap && snap.data && Array.isArray(snap.data.setlists)) {
                    this._isOffline = true;
                    this._data = snap.data;
                    this._loaded = true;
                    this.updateOfflineStatusPill();
                    this.afterDataLoaded();
                    return;
                }
                const box = document.getElementById('worshipSetlistsContainer');
                if (box) {
                    const errText = (resp && resp.data && resp.data.error)
                        || 'Offline Mode: Open Worship Hub once while online to cache your setlists and songs.';
                    box.innerHTML = `<div class="card"><p style="color:#DC2626; text-align:center;">${this.esc(errText)}</p></div>`;
                }
                this.updateOfflineStatusPill();
                return;
            }

            this._isOffline = false;
            this._data = resp.data;
            if (Array.isArray(resp.data.activeLiveSessions)) {
                this._live.activeSessions = resp.data.activeLiveSessions;
            }
            this._loaded = true;
            this.saveOfflineSnapshot(resp.data);
            this.afterDataLoaded();
            this.fetchLiveActiveSessions();
            this.startLiveActivePolling();
        };

        this._loadInFlight = run().finally(() => {
            this._loadInFlight = null;
        });
        return this._loadInFlight;
    },

    afterDataLoaded: function() {
        if (!this._calSelectedDate) {
            const today = this.todayYMD();
            this._calSelectedDate = today;
            const parts = today.split('-').map(Number);
            if (parts.length === 3) {
                this._calYear = parts[0];
                this._calMonth = parts[1] - 1;
            }
        }
        this.renderLiveMdBanner();
        this.renderMyInvites();
        this.renderOfflineCleanupBanner();
        this.updateOfflineStatusPill();
        this.renderLineups();
        this.renderSongs();
        this.renderCalendar();
        if (this._openDetailSetlistId > 0) {
            const stillExists = (this._data.setlists || []).some((s) => Number(s.id) === Number(this._openDetailSetlistId));
            if (stillExists) {
                this.renderSetlistDetailModal(this._openDetailSetlistId);
            } else {
                this.closeSetlistDetailModal();
            }
        }
    },

    // ==========================================================================
    // MY PENDING INVITES & 1-TAP ACCEPT / DECLINE
    // ==========================================================================
    renderMyInvites: function() {
        const box = document.getElementById('wsMyInvitesContainer');
        if (!box) return;
        const today = this.todayYMD();
        const pending = (this._data.myInvites || []).filter((inv) => {
            if (inv.status !== 'Pending') return false;
            return !inv.scheduled_date || inv.scheduled_date >= today;
        });

        if (pending.length === 0) {
            box.style.display = 'none';
            box.innerHTML = '';
            return;
        }

        box.style.display = 'block';
        box.innerHTML = `
            <div class="ws-my-invites-box">
                <div class="ws-my-invites-title">&#x1F514; ${pending.length} Pending Worship Role Invite${pending.length > 1 ? 's' : ''}</div>
                ${pending.map((inv) => `
                    <div class="ws-invite-row">
                        <div>
                            <strong>${this.esc(inv.setlist_name)}</strong>
                            <span class="ws-chip date" style="margin-left:6px;">&#x1F4C5; ${this.esc(inv.scheduled_date || 'TBA')}${inv.service_time ? ' &middot; ' + this.esc(inv.service_time) : ''}</span>
                            <div style="font-size:0.8rem; color:#57534E; margin-top:2px;">
                                Role: <strong>${this.esc(inv.role_name)}</strong> (${this.esc(inv.role_group)})${inv.venue ? ' &middot; ' + this.esc(inv.venue) : ''}
                            </div>
                        </div>
                        <div style="display:flex; gap:6px;">
                            <button type="button" class="btn btn-sm ws-btn-emerald" data-action="respond-assignment" data-assignment-id="${Number(inv.assignment_id)}" data-status="Accepted">&#x2705; Accept</button>
                            <button type="button" class="btn btn-danger btn-sm" data-action="respond-assignment" data-assignment-id="${Number(inv.assignment_id)}" data-status="Declined">&times; Decline</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    },

    respondToAssignment: async function(assignmentId, status) {
        if (!this.guardOnlineWrite('Respond to invite')) return;
        let decline_reason = '';
        if (status === 'Declined') {
            decline_reason = window.prompt('Optional reason for declining (e.g., Out of town, Exams):', '') || '';
        }
        const resp = await this.api(`/api/worship/v2/assignments/${assignmentId}/respond`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status, decline_reason })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to update response.');
        await this.loadModule();
    },

    // ==========================================================================
    // SETLISTS: COMPACT CARDS, PAGINATION (5/10/20) & DETAILS POP-UP MODAL
    // ==========================================================================
    setLineupFilter: function(filter, btn) {
        this._lineupFilter = filter || 'upcoming';
        this._lineupPage = 1;
        const sel = document.getElementById('wsLineupFilterSelect');
        if (sel && sel.value !== this._lineupFilter) sel.value = this._lineupFilter;
        document.querySelectorAll('[data-lineup-filter]').forEach((b) => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        this.renderLineups();
    },

    setLineupPageSize: function(rawSize) {
        const num = parseInt(rawSize, 10);
        const allowed = [5, 10, 20];
        this._lineupPageSize = allowed.includes(num) ? num : Math.min(20, Math.max(5, Number.isFinite(num) ? num : 5));
        this._lineupPage = 1;
        const sel = document.getElementById('wsLineupPageSizeSelect');
        if (sel) sel.value = String(this._lineupPageSize);
        this.renderLineups();
    },

    shiftLineupPage: function(delta) {
        const next = (Number(this._lineupPage) || 1) + (Number(delta) || 0);
        this._lineupPage = Math.max(1, next);
        this.renderLineups();
    },

    getCategoryBadgeClass: function(category) {
        if (category === 'Hataw') return 'cat-hataw';
        if (category === 'Holy Mass / Choir' || category === 'Holy Mass') return 'cat-mass';
        return 'cat';
    },

    getLiveSessionForSetlist: function(setlistId) {
        const sid = Number(setlistId);
        if (!sid) return null;
        const fromLive = (this._live.activeSessions || []).find((s) => Number(s.setlistId) === sid && s.active !== false);
        if (fromLive) return fromLive;
        const sl = (this._data.setlists || []).find((x) => Number(x.id) === sid);
        if (sl && sl.liveSession && sl.liveSession.active !== false) return sl.liveSession;
        return null;
    },

    getFilteredLineups: function() {
        const today = this.todayYMD();
        const myId = Number(this._data.currentYouthId) || 0;
        const searchEl = document.getElementById('wsLineupSearch');
        const q = (searchEl ? searchEl.value : '').trim().toLowerCase();

        let lists = [...(this._data.setlists || [])];
        if (this._lineupFilter === 'upcoming') {
            lists = lists.filter((l) => !l.scheduled_date || l.scheduled_date >= today);
            lists.sort((a, b) => (a.scheduled_date || '9999-99-99').localeCompare(b.scheduled_date || '9999-99-99'));
        } else if (this._lineupFilter === 'mine') {
            lists = lists.filter((l) => (l.assignments || []).some((a) => Number(a.youth_id) === myId));
        } else if (this._lineupFilter !== 'all') {
            lists = lists.filter((l) => (l.category || 'Worship / GIG') === this._lineupFilter);
        }

        if (q) {
            lists = lists.filter((l) => {
                const hay = [
                    l.name, l.category, l.venue, l.theme, l.notes, l.scheduled_date,
                    ...(l.songs || []).map((s) => `${s.title} ${s.slot_label || ''}`),
                    ...(l.assignments || []).map((a) => `${a.member_name} ${a.role_name}`)
                ].join(' ').toLowerCase();
                return hay.includes(q);
            });
        }
        return lists;
    },

    renderLineups: function() {
        const container = document.getElementById('worshipSetlistsContainer');
        const pagBar = document.getElementById('wsLineupPaginationBar');
        if (!container) return;

        const myId = Number(this._data.currentYouthId) || 0;
        const lists = this.getFilteredLineups();
        const total = lists.length;

        if (total === 0) {
            container.innerHTML = `
                <div class="card" style="text-align:center; padding:26px;">
                    <p style="color:var(--text-muted); margin-bottom:12px;">No setlists match this filter yet.</p>
                    <button type="button" class="btn btn-primary btn-sm" data-action="open-lineup-modal">+ Create Setlist</button>
                </div>
            `;
            if (pagBar) pagBar.style.display = 'none';
            return;
        }

        const pageSize = Math.min(20, Math.max(5, Number(this._lineupPageSize) || 5));
        const totalPages = Math.max(1, Math.ceil(total / pageSize));
        this._lineupPage = Math.max(1, Math.min(totalPages, Number(this._lineupPage) || 1));
        const startIdx = (this._lineupPage - 1) * pageSize;
        const endIdx = Math.min(total, startIdx + pageSize);
        const pageItems = lists.slice(startIdx, endIdx);

        container.innerHTML = pageItems.map((l) => this.buildCompactLineupCardHtml(l, myId)).join('');

        if (pagBar) {
            pagBar.style.display = 'flex';
            const sumEl = document.getElementById('wsLineupPaginationSummary');
            const pageEl = document.getElementById('wsLineupPageIndicator');
            const prevBtn = document.getElementById('wsLineupPrevPageBtn');
            const nextBtn = document.getElementById('wsLineupNextPageBtn');
            const sizeSel = document.getElementById('wsLineupPageSizeSelect');
            if (sumEl) sumEl.innerText = `Showing ${startIdx + 1}\u2013${endIdx} of ${total}`;
            if (pageEl) pageEl.innerText = `Page ${this._lineupPage} of ${totalPages}`;
            if (prevBtn) prevBtn.disabled = this._lineupPage <= 1;
            if (nextBtn) nextBtn.disabled = this._lineupPage >= totalPages;
            if (sizeSel) sizeSel.value = String(pageSize);
        }
    },

    buildCompactLineupCardHtml: function(l, myId) {
        const assignments = l.assignments || [];
        const songs = l.songs || [];
        const cat = l.category || 'Worship / GIG';
        const liveSession = this.getLiveSessionForSetlist(l.id);
        const hasMyPending = myId > 0 && assignments.some((a) => Number(a.youth_id) === myId && a.status === 'Pending');
        const mdHost = liveSession ? (liveSession.mdName || liveSession.hostName || 'MD') : '';
        const offlineEntry = this.getOfflineAudioSetlistMeta(l.id);
        const offlineBadgeHtml = offlineEntry
            ? (offlineEntry.pinned
                ? `<span class="ws-chip ws-chip-offline-pinned">${this.renderIcon('pin')} Pinned Offline &middot; ${this.esc(this.formatBytes(offlineEntry.totalBytes))}</span>`
                : `<span class="ws-chip ws-chip-offline-audio">${this.renderIcon('download')} Offline Audio &middot; ${this.esc(this.formatBytes(offlineEntry.totalBytes))}</span>`)
            : '';

        return `
            <div class="ws-compact-card ${liveSession ? 'is-live' : ''}" data-action="open-setlist-detail" data-setlist-id="${Number(l.id)}">
                <div class="ws-compact-top">
                    <div class="ws-compact-title-group">
                        <h3 class="ws-compact-title">${this.esc(l.name)}</h3>
                        <span class="ws-chip ${this.getCategoryBadgeClass(cat)}">${this.esc(cat)}</span>
                        ${l.status === 'Draft' ? `<span class="ws-chip status-pending">Draft</span>` : ''}
                        ${liveSession ? `<span class="ws-chip live">${this.renderIcon('radio')} LIVE MD &middot; ${this.esc(mdHost)}</span>` : ''}
                    </div>
                </div>
                <div class="ws-compact-footer">
                    <div class="ws-compact-meta">
                        <span class="ws-chip date">${this.renderIcon('calendar')} ${this.esc(l.scheduled_date || 'Date TBA')}${l.service_time ? ' &middot; ' + this.esc(l.service_time) : ''}</span>
                        ${l.venue ? `<span class="ws-chip">${this.esc(l.venue)}</span>` : ''}
                        <span class="ws-chip">${songs.length} Song${songs.length === 1 ? '' : 's'}</span>
                        <span class="ws-chip">${assignments.length} Team</span>
                        ${offlineBadgeHtml}
                        ${hasMyPending ? `<span class="ws-pending-dot">Pending</span>` : ''}
                    </div>
                    <div class="ws-compact-actions">
                        ${songs.length > 0 ? `<button type="button" class="ws-mini-btn play" data-action="play-playlist" data-setlist-id="${Number(l.id)}" data-index="0">${this.renderIcon('play')}<span>Stage</span></button>` : ''}
                        <button type="button" class="ws-mini-btn studio" data-action="open-setlist-detail" data-setlist-id="${Number(l.id)}"><span>Details</span></button>
                        ${liveSession && liveSession.isCreator ? `<button type="button" class="ws-mini-btn play" data-action="resume-live-md" data-setlist-id="${Number(l.id)}">${this.renderIcon('radio')}<span>Resume MD</span></button>` : ''}
                        ${liveSession && !liveSession.isCreator ? `<button type="button" class="ws-mini-btn play" data-action="join-live-md" data-setlist-id="${Number(l.id)}">${this.renderIcon('radio')}<span>Join Live</span></button>` : ''}
                        ${liveSession && liveSession.canStop ? `<button type="button" class="ws-mini-btn ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(l.id)}" data-override="${liveSession.isCreator ? '0' : '1'}">${this.renderIcon('stop')}<span>Stop Live</span></button>` : ''}
                    </div>
                </div>
            </div>
        `;
    },

    openSetlistDetailModal: function(setlistId) {
        const sid = Number(setlistId);
        if (!sid) return;
        this._openDetailSetlistId = sid;
        this.renderSetlistDetailModal(sid);
        const modal = document.getElementById('worshipSetlistDetailModal');
        if (modal) modal.classList.add('active');
    },

    closeSetlistDetailModal: function() {
        this._openDetailSetlistId = 0;
        const modal = document.getElementById('worshipSetlistDetailModal');
        if (modal) modal.classList.remove('active');
    },

    renderSetlistDetailModal: function(setlistId) {
        const body = document.getElementById('wsSetlistDetailBody');
        if (!body) return;
        const sl = (this._data.setlists || []).find((x) => Number(x.id) === Number(setlistId));
        if (!sl) {
            this.closeSetlistDetailModal();
            return;
        }
        const myId = Number(this._data.currentYouthId) || 0;
        body.innerHTML = this.buildLineupCardHtml(sl, myId, { inDetailModal: true });
    },

    buildLineupCardHtml: function(l, myId, opts) {
        const inModal = Boolean(opts && opts.inDetailModal);
        const assignments = l.assignments || [];
        const songs = l.songs || [];
        const comments = l.comments || [];
        const cat = l.category || 'Worship / GIG';
        const liveSession = this.getLiveSessionForSetlist(l.id);
        const mdHost = liveSession ? (liveSession.mdName || liveSession.hostName || 'MD') : '';

        const grouped = {};
        assignments.forEach((a) => {
            const grp = a.role_group || 'Band';
            if (!grouped[grp]) grouped[grp] = [];
            grouped[grp].push(a);
        });
        const groupOrder = ['Worship Leader', 'Vocals', 'Band', 'Tech / AVL', 'Custom'];
        const allGroups = [...new Set([...groupOrder.filter((g) => grouped[g]), ...Object.keys(grouped)])];

        const teamHtml = assignments.length === 0
            ? `<p style="font-size:0.8rem; color:var(--text-muted); margin:4px 0;">No team assigned yet. Tap <strong>+ Assign</strong> to schedule Worship Leader, Vocals, Choir, Band, or Custom roles.</p>`
            : allGroups.map((grp) => `
                <div class="ws-role-group">
                    <div class="ws-role-group-label">${this.esc(grp)}</div>
                    ${grouped[grp].map((a) => {
                        const isMe = myId && Number(a.youth_id) === myId;
                        const statusCls = a.status === 'Accepted' ? 'status-accepted' : (a.status === 'Declined' ? 'status-declined' : 'status-pending');
                        const statusIcon = a.status === 'Accepted' ? '&#x2705;' : (a.status === 'Declined' ? '&#x274C;' : '&#x23F3;');
                        return `
                            <div class="ws-assignment-row ${isMe ? 'is-me' : ''}">
                                <div>
                                    <strong>${this.esc(a.member_name || 'Member')}</strong>
                                    <span style="color:#6B655F;"> &middot; ${this.esc(a.role_name)}</span>
                                    ${a.decline_reason ? `<div style="font-size:0.74rem; color:#B91C1C;">Reason: ${this.esc(a.decline_reason)}</div>` : ''}
                                </div>
                                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
                                    <span class="ws-chip ${statusCls}">${statusIcon} ${this.esc(a.status)}</span>
                                    ${isMe && a.status !== 'Accepted' ? `<button type="button" class="ws-mini-btn play" data-action="respond-assignment" data-assignment-id="${Number(a.id)}" data-status="Accepted">Accept</button>` : ''}
                                    ${isMe && a.status !== 'Declined' ? `<button type="button" class="ws-mini-btn danger" data-action="respond-assignment" data-assignment-id="${Number(a.id)}" data-status="Declined">Decline</button>` : ''}
                                    <button type="button" class="ws-mini-btn danger" title="Remove assignment" data-action="remove-assignment" data-setlist-id="${Number(l.id)}" data-assignment-id="${Number(a.id)}">&times;</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `).join('');

        const songsHtml = songs.length === 0
            ? `<p style="font-size:0.8rem; color:var(--text-muted); margin:4px 0;">No songs yet. Tap <strong>+ Add Song</strong> to search Songbook or import chords.</p>`
            : `<div class="ws-song-list">${songs.map((s, idx) => {
                const effKey = s.override_key || s.song_key || 'N/A';
                const stemBadge = this.getSongStemBadgeText(s);
                const hasStems = Boolean(stemBadge);
                const hasAudio = Boolean(s.local_audio_path || s.audio_url);
                const hasChords = (s.chordpro || '').trim().length > 0;
                const hasSynced = this.parseSyncArray(s.sync_timings).length > 0;
                return `
                    <div class="ws-setlist-song-row" draggable="true" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}">
                        <div style="display:flex; align-items:center; gap:7px; flex:1; min-width:190px;">
                            <span class="ws-drag-handle" title="Drag to reorder">&#x22EE;&#x22EE;</span>
                            <span class="ws-song-num">${idx + 1}</span>
                            <div style="min-width:0;">
                                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                    ${s.slot_label ? `<span class="ws-chip slot">${this.esc(s.slot_label)}</span>` : ''}
                                    <strong style="font-size:0.9rem;">${this.esc(s.title)}</strong>
                                </div>
                                <div class="ws-meta-chips">
                                    <span class="ws-chip ${s.override_key ? 'override' : 'key'}">Key: ${this.esc(effKey)}${s.override_key && s.song_key && s.override_key !== s.song_key ? ' (orig ' + this.esc(s.song_key) + ')' : ''}</span>
                                    ${s.bpm ? `<span class="ws-chip">${this.esc(s.bpm)} BPM</span>` : ''}
                                    ${hasChords ? `<span class="ws-chip chords">ChordPro</span>` : ''}
                                    ${hasStems ? `<span class="ws-chip stems">${this.esc(stemBadge)}</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
                                    ${hasSynced ? `<span class="ws-chip synced">Synced</span>` : ''}
                                    ${s.youtube_url ? `<span class="ws-chip yt">YT</span>` : ''}
                                </div>
                                ${s.setlist_notes ? `<div style="font-size:0.74rem; color:#B45309; margin-top:2px;">&#x1F4DD; ${this.esc(s.setlist_notes)}</div>` : ''}
                            </div>
                        </div>
                        <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center;">
                            <button type="button" class="ws-mini-btn studio" data-action="play-playlist" data-setlist-id="${Number(l.id)}" data-index="${idx}">${this.renderIcon('play')}<span>Stage</span></button>
                            <button type="button" class="ws-mini-btn" title="Edit Key / Slot / Note" data-action="edit-song-override" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}">${this.renderIcon('key')}</button>
                            ${idx > 0 ? `<button type="button" class="ws-mini-btn" title="Move Up" data-action="move-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}" data-dir="-1">&uarr;</button>` : ''}
                            ${idx < songs.length - 1 ? `<button type="button" class="ws-mini-btn" title="Move Down" data-action="move-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}" data-dir="1">&darr;</button>` : ''}
                            <button type="button" class="ws-mini-btn danger" title="Remove Song" data-action="remove-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}">&times;</button>
                        </div>
                    </div>
                `;
            }).join('')}</div>`;

        const liveActionsHtml = songs.length > 0 ? (liveSession
            ? `${liveSession.isCreator
                ? `<button type="button" class="ws-mini-btn play" data-action="resume-live-md" data-setlist-id="${Number(l.id)}">${this.renderIcon('radio')}<span>Resume as MD</span></button>`
                : `<button type="button" class="ws-mini-btn play" data-action="join-live-md" data-setlist-id="${Number(l.id)}">${this.renderIcon('radio')}<span>Join Live</span></button>`}
               ${liveSession.canStop
                ? `<button type="button" class="ws-mini-btn ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(l.id)}" data-override="${liveSession.isCreator ? '0' : '1'}">${this.renderIcon('stop')}<span>Stop Live MD</span></button>`
                : ''}`
            : `<button type="button" class="ws-mini-btn studio" data-action="start-live-md" data-setlist-id="${Number(l.id)}">${this.renderIcon('radio')}<span>Start Live MD</span></button>`) : '';

        return `
            <div class="${inModal ? 'ws-detail-wrap' : 'ws-lineup-card'}${liveSession ? ' is-live' : ''}">
                <div class="${inModal ? 'ws-detail-head' : 'ws-lineup-header'}">
                    <div style="min-width:0; flex:1;">
                        <h3 class="ws-lineup-title">${this.esc(l.name)}</h3>
                        <div class="ws-meta-chips">
                            <span class="ws-chip ${this.getCategoryBadgeClass(cat)}">${this.esc(cat)}</span>
                            <span class="ws-chip date">${this.renderIcon('calendar')} ${this.esc(l.scheduled_date || 'Date TBA')}${l.service_time ? ' &middot; ' + this.esc(l.service_time) : ''}</span>
                            ${l.rehearsal_date ? `<span class="ws-chip rehearsal">Reh: ${this.esc(l.rehearsal_date)}${l.rehearsal_time ? ' ' + this.esc(l.rehearsal_time) : ''}</span>` : ''}
                            ${l.venue ? `<span class="ws-chip">${this.esc(l.venue)}</span>` : ''}
                            ${l.theme ? `<span class="ws-chip">${this.esc(l.theme)}</span>` : ''}
                            ${l.status === 'Draft' ? `<span class="ws-chip status-pending">Draft</span>` : ''}
                            ${liveSession ? `<span class="ws-chip live">${this.renderIcon('radio')} LIVE MD &middot; Host: ${this.esc(mdHost)} (${Number(liveSession.viewerCount) || 0})</span>` : ''}
                        </div>
                        ${l.notes ? `<p style="font-size:0.81rem; color:#57534E; margin:7px 0 0 0;">${this.esc(l.notes)}</p>` : ''}
                    </div>
                    ${inModal ? `<button type="button" class="close-modal" data-action="close-setlist-detail" style="font-size:28px; cursor:pointer; background:none; border:none; line-height:1;" aria-label="Close setlist details">&times;</button>` : ''}
                </div>

                <div class="${inModal ? 'ws-detail-toolbar' : 'ws-lineup-actions'}" style="margin-bottom:12px;">
                    ${songs.length > 0 ? `<button type="button" class="btn btn-sm ws-btn-emerald ws-btn-icon" data-action="play-playlist" data-setlist-id="${Number(l.id)}" data-index="0">${this.renderIcon('play')}<span>Stage Player</span></button>` : ''}
                    ${liveActionsHtml}
                    <button type="button" class="ws-mini-btn" data-action="copy-setlist-gc" data-setlist-id="${Number(l.id)}" title="Copy formatted lineup for Messenger / GC">${this.renderIcon('copy')}<span>Copy GC</span></button>
                    <button type="button" class="ws-mini-btn" data-action="duplicate-setlist" data-setlist-id="${Number(l.id)}" title="Duplicate as Draft">${this.renderIcon('plus')}<span>Duplicate</span></button>
                    <button type="button" class="ws-mini-btn" data-action="notify-team" data-setlist-id="${Number(l.id)}">${this.renderIcon('bell')}<span>Remind Team</span></button>
                    <button type="button" class="ws-mini-btn" data-action="open-lineup-modal" data-setlist-id="${Number(l.id)}">${this.renderIcon('edit')}<span>Edit</span></button>
                    ${this._data.canDelete ? `<button type="button" class="ws-mini-btn danger" data-action="delete-lineup" data-setlist-id="${Number(l.id)}" title="Delete Setlist">${this.renderIcon('trash')}<span>Delete</span></button>` : ''}
                </div>

                ${inModal ? this.buildSetlistOfflinePackBarHtml(l) : ''}

                <div class="ws-lineup-grid">
                    <div class="ws-section-box">
                        <div class="ws-section-head">
                            <h4>Assigned Team (${assignments.length})</h4>
                            <button type="button" class="ws-mini-btn studio" data-action="open-assign-modal" data-setlist-id="${Number(l.id)}">+ Assign</button>
                        </div>
                        ${teamHtml}
                    </div>
                    <div class="ws-section-box">
                        <div class="ws-section-head">
                            <h4>Song Setlist (${songs.length})</h4>
                            <div style="display:flex; gap:4px;">
                                <button type="button" class="ws-mini-btn play" data-action="open-import-modal" data-setlist-id="${Number(l.id)}">+ Import URL</button>
                                <button type="button" class="ws-mini-btn studio" data-action="open-picker-modal" data-setlist-id="${Number(l.id)}">+ Add Song</button>
                            </div>
                        </div>
                        ${songsHtml}
                    </div>
                </div>

                <div class="ws-notes-box">
                    <div style="font-size:0.75rem; font-weight:800; color:#78716C; margin-bottom:6px;">Team Rehearsal Notes (${comments.length})</div>
                    ${comments.map((c) => `
                        <div class="ws-comment-item">
                            <div><strong>${this.esc(c.author_name || 'Member')}:</strong> ${this.esc(c.comment)} <span style="color:#A8A29E; font-size:0.72rem;">(${this.esc((c.created_at || '').slice(5, 16))})</span></div>
                            ${(Number(c.youth_id) === myId || this._data.canDelete) ? `<button type="button" class="ws-mini-btn danger" data-action="delete-comment" data-setlist-id="${Number(l.id)}" data-comment-id="${Number(c.id)}">&times;</button>` : ''}
                        </div>
                    `).join('')}
                    <form data-action="post-lineup-comment" data-setlist-id="${Number(l.id)}" style="display:flex; gap:6px; margin-top:6px;">
                        <input type="text" class="form-control ws-comment-input" placeholder="Leave a transition, dress code, or rehearsal note..." style="font-size:0.83rem; padding:6px 10px;">
                        <button type="submit" class="btn btn-outline btn-sm">Post</button>
                    </form>
                </div>
            </div>
        `;
    },

    openLineupModal: function(setlistId, prefillDate) {
        const form = document.getElementById('wsLineupForm');
        if (form) form.reset();
        const existing = setlistId ? (this._data.setlists || []).find((s) => s.id === setlistId) : null;
        document.getElementById('wsLineupModalTitle').innerText = existing ? `Edit Setlist: ${existing.name}` : 'Create Setlist';
        document.getElementById('wsLineupId').value = existing ? existing.id : '';
        document.getElementById('wsLineupName').value = existing ? (existing.name || '') : '';
        document.getElementById('wsLineupCategory').value = existing ? (existing.category || 'Worship / GIG') : 'Worship / GIG';
        document.getElementById('wsLineupDate').value = existing ? (existing.scheduled_date || '') : (prefillDate || this.todayYMD());
        document.getElementById('wsLineupTime').value = existing ? (existing.service_time || '') : '09:00';
        document.getElementById('wsLineupRehearsalDate').value = existing ? (existing.rehearsal_date || '') : '';
        document.getElementById('wsLineupRehearsalTime').value = existing ? (existing.rehearsal_time || '') : '';
        document.getElementById('wsLineupVenue').value = existing ? (existing.venue || '') : '';
        document.getElementById('wsLineupTheme').value = existing ? (existing.theme || '') : '';
        document.getElementById('wsLineupStatus').value = existing ? (existing.status || 'Published') : 'Published';
        document.getElementById('wsLineupNotes').value = existing ? (existing.notes || '') : '';
        document.getElementById('worshipSetlistModal').classList.add('active');
    },

    closeLineupModal: function() {
        document.getElementById('worshipSetlistModal').classList.remove('active');
    },

    saveLineup: async function(e) {
        e.preventDefault();
        if (!this.guardOnlineWrite('Save setlist')) return;
        const id = document.getElementById('wsLineupId').value;
        const payload = {
            name: document.getElementById('wsLineupName').value,
            category: document.getElementById('wsLineupCategory').value,
            scheduled_date: document.getElementById('wsLineupDate').value,
            service_time: document.getElementById('wsLineupTime').value,
            rehearsal_date: document.getElementById('wsLineupRehearsalDate').value,
            rehearsal_time: document.getElementById('wsLineupRehearsalTime').value,
            venue: document.getElementById('wsLineupVenue').value,
            theme: document.getElementById('wsLineupTheme').value,
            status: document.getElementById('wsLineupStatus').value,
            notes: document.getElementById('wsLineupNotes').value
        };
        const resp = await this.api(id ? `/api/worship/v2/setlists/${id}` : '/api/worship/v2/setlists', {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to save setlist.');
        this.closeLineupModal();
        await this.loadModule();
    },

    duplicateSetlist: async function(setlistId) {
        if (!this.guardOnlineWrite('Duplicate setlist')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl) return;
        const includeRoles = window.confirm(`Duplicate "${sl.name}" into a new Draft setlist.\n\nClick OK to also clone Assigned Team Roles (as Pending), or Cancel to clone Songs only.`);
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/duplicate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ include_roles: includeRoles })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to duplicate setlist.');
        await this.loadModule();
        alert(`Duplicated into Draft setlist (${resp.data.cloned_songs_count || 0} songs${includeRoles ? `, ${resp.data.cloned_roles_count || 0} roles` : ''}).`);
    },

    copySetlistForMessenger: async function(setlistId) {
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl) return;
        const lines = [];
        lines.push(`${sl.name} [${sl.category || 'Worship / GIG'}]`);
        if (sl.scheduled_date) lines.push(`Date: ${sl.scheduled_date}${sl.service_time ? ' | Call Time: ' + sl.service_time : ''}`);
        if (sl.rehearsal_date) lines.push(`Rehearsal: ${sl.rehearsal_date}${sl.rehearsal_time ? ' ' + sl.rehearsal_time : ''}`);
        if (sl.venue) lines.push(`Venue: ${sl.venue}`);
        if (sl.theme) lines.push(`Theme: ${sl.theme}`);

        lines.push('');
        lines.push('ASSIGNED TEAM:');
        if ((sl.assignments || []).length === 0) {
            lines.push('- TBA');
        } else {
            (sl.assignments || []).forEach((a) => {
                lines.push(`- ${a.role_name}: ${a.member_name || 'Member'} (${a.status})`);
            });
        }

        lines.push('');
        lines.push('SONGS:');
        if ((sl.songs || []).length === 0) {
            lines.push('- No songs yet');
        } else {
            (sl.songs || []).forEach((s, i) => {
                const effKey = s.override_key || s.song_key || 'N/A';
                const slot = s.slot_label ? `[${s.slot_label}] ` : '';
                const note = s.setlist_notes ? ` — ${s.setlist_notes}` : '';
                lines.push(`${i + 1}. ${slot}${s.title} (Key: ${effKey})${note}`);
            });
        }

        if (sl.notes) {
            lines.push('');
            lines.push(`Notes: ${sl.notes}`);
        }

        const text = lines.join('\n');
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(text);
                alert('Lineup copied! Paste directly into Messenger / GC.');
                return;
            }
        } catch (_) {}
        window.prompt('Copy this lineup for Messenger / GC:', text);
    },

    deleteLineup: function(setlistId) {
        if (!this.guardOnlineWrite('Delete setlist')) return;
        this.confirmAction('Permanently delete this setlist, its assignments, and its song list?', async () => {
            const resp = await this.api(`/api/worship/v2/setlists/${setlistId}`, { method: 'DELETE' });
            if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to delete setlist.');
            await this.loadModule();
        });
    },

    notifyLineupTeam: async function(setlistId) {
        if (!this.guardOnlineWrite('Send team reminder')) return;
        const msg = window.prompt('Optional custom reminder message (leave blank for standard reminder):', '');
        if (msg === null) return;
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: msg })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to send push reminders.');
        alert(`Push reminder sent to ${resp.data.notified_count || 0} scheduled team member(s)!`);
    },

    postLineupComment: async function(e, setlistId, form) {
        e.preventDefault();
        if (!this.guardOnlineWrite('Post rehearsal note')) return;
        const input = form ? form.querySelector('.ws-comment-input') : null;
        if (!input || !input.value.trim()) return;
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/comments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ comment: input.value.trim() })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to post note.');
        input.value = '';
        await this.loadModule();
    },

    deleteLineupComment: async function(setlistId, commentId) {
        if (!this.guardOnlineWrite('Delete note')) return;
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/comments/${commentId}`, { method: 'DELETE' });
        if (resp.ok) await this.loadModule();
    },

    // ==========================================================================
    // ROLE ASSIGNMENT MODAL (PRESETS + FULL CUSTOM ROLE + BLOCKOUT CHECK)
    // ==========================================================================
    openAssignModal: function(setlistId) {
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        document.getElementById('wsAssignSetlistId').value = setlistId;
        document.getElementById('wsAssignModalTitle').innerText = sl ? `Assign Team — ${sl.name}` : 'Assign Team Member';
        document.getElementById('wsAssignRoleGroup').value = 'Worship Leader';
        document.getElementById('wsAssignRoleName').value = 'Worship Leader';
        document.getElementById('wsAssignMemberSearch').value = '';
        document.getElementById('wsAssignBlockoutWarning').style.display = 'none';
        document.querySelectorAll('#wsRolePresetChips .ws-role-chip').forEach((c, i) => c.classList.toggle('active', i === 0));
        this.renderAssignMemberOptions();
        document.getElementById('worshipAssignModal').classList.add('active');
    },

    closeAssignModal: function() {
        document.getElementById('worshipAssignModal').classList.remove('active');
    },

    pickRolePreset: function(group, roleName, btn) {
        document.getElementById('wsAssignRoleGroup').value = group;
        document.getElementById('wsAssignRoleName').value = roleName;
        document.querySelectorAll('#wsRolePresetChips .ws-role-chip').forEach((c) => c.classList.remove('active'));
        if (btn) btn.classList.add('active');
    },

    renderAssignMemberOptions: function() {
        const sel = document.getElementById('wsAssignMemberSelect');
        if (!sel) return;
        const setlistId = Number(document.getElementById('wsAssignSetlistId').value);
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        const targetDate = sl ? sl.scheduled_date : '';
        const q = (document.getElementById('wsAssignMemberSearch').value || '').trim().toLowerCase();

        const blockedSet = new Map();
        (this._data.blockouts || []).forEach((b) => {
            if (targetDate && b.block_date === targetDate) blockedSet.set(Number(b.youth_id), b.reason || 'Unavailable');
        });

        const members = (this._data.teamDirectory || []).filter((m) => {
            if (!q) return true;
            return `${m.name} ${(m.ministries || []).join(' ')} ${(m.sub_roles || []).join(' ')}`.toLowerCase().includes(q);
        });

        sel.innerHTML = members.map((m) => {
            const star = m.is_seraphs ? '&#x2B50; ' : '';
            const roles = (m.sub_roles && m.sub_roles.length) ? ` [${m.sub_roles.join(', ')}]` : (m.ministries && m.ministries.length ? ` [${m.ministries[0]}]` : '');
            const blk = blockedSet.has(Number(m.id)) ? ` &#x1F6AB; BLOCKED (${this.esc(blockedSet.get(Number(m.id)))})` : '';
            return `<option value="${Number(m.id)}">${star}${this.esc(m.name + roles)}${blk}</option>`;
        }).join('');
    },

    submitAssignment: async function(force) {
        if (!this.guardOnlineWrite('Assign team member')) return;
        const setlistId = Number(document.getElementById('wsAssignSetlistId').value);
        const youthId = Number(document.getElementById('wsAssignMemberSelect').value);
        const roleGroup = document.getElementById('wsAssignRoleGroup').value;
        const roleName = document.getElementById('wsAssignRoleName').value.trim();
        const warnBox = document.getElementById('wsAssignBlockoutWarning');

        if (!youthId) return alert('Please select a member from the list.');
        if (!roleName) return alert('Please enter or tap a role name.');

        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/assignments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ youth_id: youthId, role_group: roleGroup, role_name: roleName, force: Boolean(force) })
        });

        if (resp.status === 409 && resp.data && resp.data.blocked) {
            warnBox.style.display = 'block';
            warnBox.innerHTML = `
                <strong>&#x26A0;&#xFE0F; Blockout Conflict:</strong> ${this.esc(resp.data.error)}
                <div style="margin-top:8px;">
                    <button type="button" class="btn btn-danger btn-sm" data-action="submit-assignment" data-force="1">Override &amp; Assign Anyway</button>
                </div>
            `;
            return;
        }
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to assign member.');

        warnBox.style.display = 'none';
        this.closeAssignModal();
        await this.loadModule();
    },

    removeAssignment: async function(setlistId, assignmentId) {
        if (!this.guardOnlineWrite('Remove assignment')) return;
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/assignments/${assignmentId}`, { method: 'DELETE' });
        if (resp.ok) await this.loadModule();
    },

    // ==========================================================================
    // SEARCH-FIRST SONG PICKER & SETLIST SONG REORDERING
    // ==========================================================================
    openAddSongToLineupModal: function(setlistId) {
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        document.getElementById('wsAddSongLineupId').value = setlistId;
        document.getElementById('wsAddSongLineupTitle').innerText = sl ? `Add Song — ${sl.name}` : 'Add Song to Setlist';
        document.getElementById('wsPickerSearchInput').value = '';
        document.getElementById('wsLineupSongSlotLabel').value = '';
        document.getElementById('wsLineupSongKeyOverride').value = '';
        document.getElementById('wsLineupSongNote').value = '';
        this.renderSongPickerResults();
        document.getElementById('worshipAddSongToLineupModal').classList.add('active');
        setTimeout(() => {
            const inp = document.getElementById('wsPickerSearchInput');
            if (inp) inp.focus();
        }, 50);
    },

    closeAddSongToLineupModal: function() {
        document.getElementById('worshipAddSongToLineupModal').classList.remove('active');
    },

    renderSongPickerResults: function() {
        const box = document.getElementById('wsPickerResultsList');
        if (!box) return;
        const q = (document.getElementById('wsPickerSearchInput').value || '').trim().toLowerCase();
        const setlistId = Number(document.getElementById('wsAddSongLineupId').value);
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        const alreadyIds = new Set((sl && sl.songs ? sl.songs : []).map((x) => Number(x.song_id)));

        const songs = (this._data.songs || []).filter((s) => {
            if (!q) return true;
            const hay = `${s.title || ''} ${s.artist || ''} ${s.song_key || ''} ${s.category || ''} ${s.tags || ''}`.toLowerCase();
            return hay.includes(q);
        });

        if (songs.length === 0) {
            box.innerHTML = `<div style="text-align:center; padding:18px; font-size:0.84rem; color:var(--text-muted);">No matching songs found in Songbook. Use <strong>Import from URL / Smart Paste</strong> or <strong>Create New Song Manually</strong> below!</div>`;
            return;
        }

        box.innerHTML = songs.slice(0, 60).map((s) => {
            const inSet = alreadyIds.has(Number(s.id));
            const lastSung = s.last_sung_date ? `Last sung: ${this.esc(s.last_sung_date)}` : 'Never sung';
            const usage = Number(s.usage_count) || 0;
            const hasChords = (s.chordpro || '').trim().length > 0;
            const stemBadge = this.getSongStemBadgeText(s);
            const hasStems = Boolean(stemBadge);
            const hasAudio = Boolean(s.local_audio_path || s.audio_url);
            return `
                <div class="ws-picker-row">
                    <div style="min-width:0; flex:1;">
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                            <strong style="font-size:0.88rem;">${this.esc(s.title)}</strong>
                            <span class="ws-chip key">${this.esc(s.song_key || 'N/A')}</span>
                            <span class="ws-chip ${this.getCategoryBadgeClass(s.category)}">${this.esc(s.category || 'Worship')}</span>
                            ${hasChords ? `<span class="ws-chip chords">Chords</span>` : ''}
                            ${hasStems ? `<span class="ws-chip stems">${this.esc(stemBadge)}</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
                        </div>
                        <div class="ws-picker-meta">
                            ${this.esc(s.artist || 'Unknown Artist')} &middot; ${lastSung} &middot; Used ${usage}x
                        </div>
                    </div>
                    <button type="button" class="btn btn-sm ${inSet ? 'btn-outline' : 'btn-primary'}" ${inSet ? 'disabled' : ''} data-action="picker-add-song" data-song-id="${Number(s.id)}">${inSet ? 'Added' : '+ Add'}</button>
                </div>
            `;
        }).join('');
    },

    confirmAddSongToLineup: async function(songId) {
        if (!this.guardOnlineWrite('Add song to setlist')) return;
        const setlistId = Number(document.getElementById('wsAddSongLineupId').value);
        const overrideKey = document.getElementById('wsLineupSongKeyOverride').value;
        const slotLabel = document.getElementById('wsLineupSongSlotLabel').value.trim();
        const notes = document.getElementById('wsLineupSongNote').value.trim();
        if (!songId) return alert('Please select a song.');

        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/songs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ song_id: songId, override_key: overrideKey, slot_label: slotLabel, notes })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to add song.');
        await this.loadModule();
        this.renderSongPickerResults();
    },

    editLineupSongOverride: async function(setlistId, mappingId) {
        if (!this.guardOnlineWrite('Edit song override')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        const song = sl && (sl.songs || []).find((x) => x.mapping_id === mappingId);
        if (!song) return;
        const newSlot = window.prompt(`Slot Label for "${song.title}" (e.g., Hataw, Praise, Worship, Entrance, Communion):`, song.slot_label || '');
        if (newSlot === null) return;
        const newKey = window.prompt(`Setlist Key Override for "${song.title}" (blank = master key ${song.song_key || 'N/A'}):`, song.override_key || song.song_key || '');
        if (newKey === null) return;
        const newNote = window.prompt(`Transition / arrangement note for "${song.title}":`, song.setlist_notes || '');
        if (newNote === null) return;

        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/songs/${mappingId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slot_label: newSlot.trim(), override_key: newKey.trim(), notes: newNote.trim() })
        });
        if (resp.ok) await this.loadModule();
    },

    moveLineupSong: async function(setlistId, mappingId, dir) {
        if (!this.guardOnlineWrite('Reorder songs')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs) return;
        const ids = sl.songs.map((s) => s.mapping_id);
        const idx = ids.indexOf(mappingId);
        const target = idx + dir;
        if (idx === -1 || target < 0 || target >= ids.length) return;
        [ids[idx], ids[target]] = [ids[target], ids[idx]];

        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/songs/reorder`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mapping_ids: ids })
        });
        if (resp.ok) await this.loadModule();
    },

    reorderSetlistSongByDrop: async function(setlistId, srcMappingId, targetMappingId) {
        if (!this.guardOnlineWrite('Reorder songs')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs) return;
        const ids = sl.songs.map((s) => Number(s.mapping_id));
        const fromIdx = ids.indexOf(Number(srcMappingId));
        const toIdx = ids.indexOf(Number(targetMappingId));
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
        const [moved] = ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, moved);

        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/songs/reorder`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mapping_ids: ids })
        });
        if (resp.ok) await this.loadModule();
    },

    removeSongFromLineup: async function(setlistId, mappingId) {
        if (!this.guardOnlineWrite('Remove song')) return;
        const resp = await this.api(`/api/worship/v2/setlists/${setlistId}/songs/${mappingId}`, { method: 'DELETE' });
        if (resp.ok) await this.loadModule();
    },

    // ==========================================================================
    // WORSHIP CALENDAR & BLOCKOUT DATES
    // ==========================================================================
    shiftCalendarMonth: function(delta) {
        this._calMonth += delta;
        if (this._calMonth < 0) { this._calMonth = 11; this._calYear--; }
        if (this._calMonth > 11) { this._calMonth = 0; this._calYear++; }
        this.renderCalendar();
    },

    renderCalendar: function() {
        const grid = document.getElementById('wsCalendarGrid');
        const label = document.getElementById('wsCalMonthLabel');
        if (!grid || !label) return;

        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        label.innerText = `${monthNames[this._calMonth]} ${this._calYear}`;

        const firstDay = new Date(this._calYear, this._calMonth, 1).getDay();
        const daysInMonth = new Date(this._calYear, this._calMonth + 1, 0).getDate();
        const today = this.todayYMD();

        const byDate = {};
        const addItem = (d, item) => {
            if (!d) return;
            if (!byDate[d]) byDate[d] = [];
            byDate[d].push(item);
        };

        (this._data.setlists || []).forEach((sl) => {
            if (sl.scheduled_date) addItem(sl.scheduled_date, { type: 'service', label: sl.name, data: sl });
            if (sl.rehearsal_date) addItem(sl.rehearsal_date, { type: 'rehearsal', label: 'Reh: ' + sl.name, data: sl });
        });
        (this._data.blockouts || []).forEach((b) => {
            addItem(b.block_date, { type: 'blockout', label: (b.member_name || 'Blocked'), data: b });
        });

        let html = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => `<div class="ws-cal-dow">${d}</div>`).join('');
        for (let i = 0; i < firstDay; i++) html += `<div class="ws-cal-cell empty"></div>`;

        for (let day = 1; day <= daysInMonth; day++) {
            const ymd = `${this._calYear}-${String(this._calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const items = byDate[ymd] || [];
            const cls = [
                'ws-cal-cell',
                ymd === today ? 'today' : '',
                ymd === this._calSelectedDate ? 'selected' : ''
            ].join(' ');
            html += `
                <div class="${cls}" data-action="cal-select-day" data-date="${this.esc(ymd)}">
                    <div class="ws-cal-daynum">${day}</div>
                    <div class="ws-cal-dot-row">
                        ${items.slice(0, 3).map((it) => `<div class="ws-cal-pill ${it.type}">${it.type === 'blockout' ? '&#x1F6AB; ' : ''}${this.esc(it.label)}</div>`).join('')}
                        ${items.length > 3 ? `<div class="ws-cal-pill">+${items.length - 3} more</div>` : ''}
                    </div>
                </div>
            `;
        }
        grid.innerHTML = html;
        this.renderCalendarDayDetail(byDate);
        this.renderBlockoutsLists();
    },

    selectCalendarDay: function(ymd) {
        this._calSelectedDate = ymd;
        this.renderCalendar();
    },

    renderCalendarDayDetail: function(byDate) {
        const box = document.getElementById('wsCalendarDayDetail');
        if (!box) return;
        const d = this._calSelectedDate || this.todayYMD();
        const items = byDate[d] || [];

        if (items.length === 0) {
            box.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                <span style="font-size:0.85rem; color:var(--text-muted);">No services, rehearsals, or blockouts on <strong>${this.esc(d)}</strong>.</span>
                <button type="button" class="btn btn-outline btn-sm" data-action="open-lineup-modal" data-prefill-date="${this.esc(d)}">+ Schedule Setlist on ${this.esc(d)}</button>
            </div>`;
            return;
        }

        box.innerHTML = `
            <h4 style="margin:0 0 8px 0;">&#x1F4C5; Schedule for ${this.esc(d)}</h4>
            ${items.map((it) => {
                if (it.type === 'blockout') {
                    return `<div class="ws-assignment-row"><span>&#x1F6AB; <strong>${this.esc(it.data.member_name || 'Member')}</strong> unavailable &mdash; ${this.esc(it.data.reason || 'Blocked out')}</span></div>`;
                }
                const sl = it.data;
                return `
                    <div class="ws-assignment-row">
                        <div>
                            <span class="ws-chip ${it.type === 'service' ? 'date' : 'rehearsal'}">${it.type === 'service' ? 'Service' : 'Rehearsal'}</span>
                            <strong style="margin-left:6px;">${this.esc(sl.name)}</strong>
                            <span style="font-size:0.78rem; color:#6B655F;"> &middot; ${(sl.songs || []).length} songs &middot; ${(sl.assignments || []).length} assigned</span>
                        </div>
                        <button type="button" class="ws-mini-btn studio" data-action="open-setlist-detail" data-setlist-id="${Number(sl.id)}">View Setlist</button>
                    </div>
                `;
            }).join('')}
        `;
    },

    renderBlockoutsLists: function() {
        const myBox = document.getElementById('wsMyBlockoutsList');
        const teamBox = document.getElementById('wsTeamBlockoutsList');
        const today = this.todayYMD();

        if (myBox) {
            const mine = (this._data.myBlockouts || []).filter((b) => b.block_date >= today);
            myBox.innerHTML = mine.length === 0
                ? `<p style="font-size:0.8rem; color:var(--text-muted); margin:0;">No upcoming blockout dates.</p>`
                : mine.map((b) => `
                    <div class="ws-assignment-row">
                        <span><strong>${this.esc(b.block_date)}</strong> &middot; ${this.esc(b.reason || 'Unavailable')}</span>
                        <button type="button" class="ws-mini-btn danger" data-action="delete-blockout" data-blockout-id="${Number(b.id)}">&times;</button>
                    </div>
                `).join('');
        }
        if (teamBox) {
            const team = (this._data.blockouts || []).filter((b) => b.block_date >= today).slice(0, 15);
            teamBox.innerHTML = team.length === 0
                ? `<p style="font-size:0.8rem; color:var(--text-muted); margin:0;">No upcoming team blockouts.</p>`
                : team.map((b) => `
                    <div class="ws-assignment-row">
                        <span><strong>${this.esc(b.member_name || 'Member')}</strong> &middot; ${this.esc(b.block_date)}</span>
                        <span style="font-size:0.78rem; color:#6B655F;">${this.esc(b.reason || 'Unavailable')}</span>
                    </div>
                `).join('');
        }
    },

    addBlockout: async function(e) {
        e.preventDefault();
        if (!this.guardOnlineWrite('Save blockout date')) return;
        const block_date = document.getElementById('wsBlockoutDate').value;
        const reason = document.getElementById('wsBlockoutReason').value.trim();
        const resp = await this.api('/api/worship/v2/blockouts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ block_date, reason })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to save blockout date.');
        document.getElementById('wsBlockoutForm').reset();
        await this.loadModule();
    },

    deleteBlockout: async function(id) {
        if (!this.guardOnlineWrite('Remove blockout date')) return;
        const resp = await this.api(`/api/worship/v2/blockouts/${id}`, { method: 'DELETE' });
        if (resp.ok) await this.loadModule();
    },

    // ==========================================================================
    // SMART CHORD CHART IMPORTER (URL GRABBER + PASTE CONVERTER)
    // ==========================================================================
    openImportModal: function(preselectSetlistId) {
        this.closeAddSongToLineupModal();
        const form = document.getElementById('wsImportSaveForm');
        if (form) form.reset();
        document.getElementById('wsImportUrlInput').value = '';
        document.getElementById('wsImportRawPaste').value = '';
        document.getElementById('wsImpSourceUrl').value = '';
        this.setImportStatus('', 'info');

        const sel = document.getElementById('wsImpTargetSetlist');
        if (sel) {
            sel.innerHTML = `<option value="">-- Save to Songbook Only --</option>` +
                (this._data.setlists || []).map((l) => `<option value="${Number(l.id)}">${this.esc(l.name)} (${this.esc(l.scheduled_date || 'TBA')})</option>`).join('');
            if (preselectSetlistId) sel.value = String(preselectSetlistId);
        }

        this.switchImportTab('url');
        document.getElementById('worshipImportModal').classList.add('active');
    },

    closeImportModal: function() {
        document.getElementById('worshipImportModal').classList.remove('active');
    },

    switchImportTab: function(tab) {
        document.getElementById('wsImpPanelUrl').style.display = (tab === 'url') ? 'block' : 'none';
        document.getElementById('wsImpPanelPaste').style.display = (tab === 'paste') ? 'block' : 'none';
        document.getElementById('wsImpTabUrl').classList.toggle('active', tab === 'url');
        document.getElementById('wsImpTabPaste').classList.toggle('active', tab === 'paste');
    },

    setImportStatus: function(msg, type) {
        const box = document.getElementById('wsImportStatusMsg');
        if (!box) return;
        if (!msg) {
            box.style.display = 'none';
            box.innerText = '';
            return;
        }
        box.style.display = 'block';
        if (type === 'error') {
            box.style.background = '#FEF2F2';
            box.style.color = '#991B1B';
            box.style.border = '1px solid #FCA5A5';
        } else if (type === 'success') {
            box.style.background = '#ECFDF5';
            box.style.color = '#065F46';
            box.style.border = '1px solid #6EE7B7';
        } else {
            box.style.background = '#EFF6FF';
            box.style.color = '#1E40AF';
            box.style.border = '1px solid #93C5FD';
        }
        box.innerText = msg;
    },

    setSelectKeySafe: function(selectId, keyVal) {
        const el = document.getElementById(selectId);
        if (!el || !keyVal) return;
        const clean = String(keyVal).trim();
        const opts = Array.from(el.options).map((o) => o.value);
        if (opts.includes(clean)) el.value = clean;
    },

    fetchChordUrl: async function() {
        if (!this.guardOnlineWrite('Import from URL')) return;
        const urlInput = document.getElementById('wsImportUrlInput');
        const btn = document.getElementById('wsImportFetchBtn');
        const url = (urlInput ? urlInput.value : '').trim();
        if (!url) return alert('Please paste a chord chart link URL first.');

        btn.disabled = true;
        btn.innerText = 'Grabbing...';
        this.setImportStatus('Fetching webpage and converting chords to ChordPro...', 'info');

        try {
            const resp = await this.api('/api/worship/v2/import-url', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });
            if (!resp.ok || !resp.data || !resp.data.ok) {
                const errMsg = (resp.data && resp.data.error) || 'Could not grab chords from that link.';
                this.setImportStatus(errMsg, 'error');
                if (resp.data && resp.data.fallback_paste) {
                    this.switchImportTab('paste');
                    document.getElementById('wsImportRawPaste').focus();
                }
                return;
            }
            const d = resp.data;
            if (d.title) document.getElementById('wsImpTitle').value = d.title;
            if (d.artist) document.getElementById('wsImpArtist').value = d.artist;
            if (d.song_key) this.setSelectKeySafe('wsImpKey', d.song_key);
            if (d.bpm) document.getElementById('wsImpBpm').value = d.bpm;
            document.getElementById('wsImpSourceUrl').value = d.source_url || url;
            document.getElementById('wsImpChordPro').value = d.chordpro || '';
            this.setImportStatus(`Imported successfully! Detected ${d.chords_found || 0} chords${d.song_key ? ' (Key: ' + d.song_key + ')' : ''}.`, 'success');
        } finally {
            btn.disabled = false;
            btn.innerText = 'Grab & Convert';
        }
    },

    convertPastedChords: async function() {
        if (!this.guardOnlineWrite('Convert chords')) return;
        const raw = document.getElementById('wsImportRawPaste').value;
        if (!raw.trim()) return alert('Please paste chords and lyrics into the box first.');

        this.setImportStatus('Converting chords-over-lyrics into transposable ChordPro...', 'info');
        const resp = await this.api('/api/worship/v2/convert-chords', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: raw })
        });
        if (!resp.ok || !resp.data) {
            return this.setImportStatus((resp.data && resp.data.error) || 'Conversion failed.', 'error');
        }
        const d = resp.data;
        if (d.title && !document.getElementById('wsImpTitle').value) document.getElementById('wsImpTitle').value = d.title;
        if (d.artist && !document.getElementById('wsImpArtist').value) document.getElementById('wsImpArtist').value = d.artist;
        if (d.song_key) this.setSelectKeySafe('wsImpKey', d.song_key);
        if (d.bpm && !document.getElementById('wsImpBpm').value) document.getElementById('wsImpBpm').value = d.bpm;
        document.getElementById('wsImpChordPro').value = d.chordpro || '';
        this.setImportStatus(`Converted ${d.chords_found || 0} chords to ChordPro${d.song_key ? ' (Detected Key: ' + d.song_key + ')' : ''}!`, 'success');
    },

    autoConvertEditBox: async function() {
        if (!this.guardOnlineWrite('Auto-convert chords')) return;
        const ta = document.getElementById('editSongChordPro');
        if (!ta || !ta.value.trim()) return alert('Paste standard chords-over-lyrics into the box first, then click Auto-Convert.');
        const resp = await this.api('/api/worship/v2/convert-chords', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: ta.value })
        });
        if (!resp.ok || !resp.data) return alert('Conversion failed.');
        ta.value = resp.data.chordpro || ta.value;
        if (resp.data.song_key && !document.getElementById('editSongKey').value) {
            this.setSelectKeySafe('editSongKey', resp.data.song_key);
        }
        alert(`Converted ${resp.data.chords_found || 0} chords to transposable ChordPro!`);
    },

    saveImportedSong: async function(e) {
        e.preventDefault();
        if (!this.guardOnlineWrite('Save imported song')) return;
        const title = document.getElementById('wsImpTitle').value.trim();
        if (!title) return alert('Song title is required.');

        const payload = {
            title,
            artist: document.getElementById('wsImpArtist').value.trim(),
            category: document.getElementById('wsImpCategory').value,
            song_key: document.getElementById('wsImpKey').value,
            bpm: document.getElementById('wsImpBpm').value,
            time_signature: '4/4',
            youtube_url: document.getElementById('wsImpYoutube').value.trim(),
            chord_chart_url: document.getElementById('wsImpSourceUrl').value.trim(),
            chordpro: document.getElementById('wsImpChordPro').value
        };

        const createResp = await this.api('/api/worship/v2/songs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!createResp.ok || !createResp.data || !createResp.data.id) {
            return alert((createResp.data && createResp.data.error) || 'Failed to save imported song.');
        }

        const newSongId = createResp.data.id;
        const targetSetlistId = Number(document.getElementById('wsImpTargetSetlist').value);
        const overrideKey = document.getElementById('wsImpOverrideKey').value;
        const slotLabel = document.getElementById('wsImpSlotLabel').value.trim();

        if (targetSetlistId) {
            await this.api(`/api/worship/v2/setlists/${targetSetlistId}/songs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ song_id: newSongId, override_key: overrideKey, slot_label: slotLabel })
            });
        }

        this.closeImportModal();
        await this.loadModule();
        this.openStudioForSong(newSongId, overrideKey || '');
    },

    // ==========================================================================
    // SONGBOOK & DIRECT AUDIO / 8-TRACK STAGE UPLOADS (6 STEMS + CLICK + CUE)
    // ==========================================================================
    getSongStemCount: function(song) {
        if (!song) return 0;
        const cols = [
            'stem_vocals_path',
            'stem_drums_path',
            'stem_bass_path',
            'stem_guitar_path',
            'stem_piano_path',
            'stem_other_path'
        ];
        return cols.reduce((acc, col) => acc + (song[col] ? 1 : 0), 0);
    },

    hasSongStems: function(song) {
        return this.getSongStemCount(song) > 0;
    },

    getSongStemBadgeText: function(song) {
        const count = this.getSongStemCount(song);
        if (count <= 0) return '';
        return count === 6 ? '6-Stems' : `Stems (${count})`;
    },

    setSongFilter: function(filter, btn) {
        this._songFilter = filter;
        document.querySelectorAll('[data-song-filter]').forEach((b) => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        this.renderSongs();
    },

    renderSongs: function() {
        const container = document.getElementById('worshipLibraryList');
        if (!container) return;

        const q = (document.getElementById('wsSongSearch') ? document.getElementById('wsSongSearch').value : '').trim().toLowerCase();
        let songs = [...(this._data.songs || [])];

        if (this._songFilter === 'chords') songs = songs.filter((s) => (s.chordpro || '').trim().length > 0);
        else if (this._songFilter === 'audio') songs = songs.filter((s) => Boolean(s.local_audio_path || s.audio_url || this.hasSongStems(s) || s.stem_click_path || s.stem_cue_path));
        else if (this._songFilter === 'stems') songs = songs.filter((s) => this.hasSongStems(s));
        else if (this._songFilter === 'synced') songs = songs.filter((s) => this.parseSyncArray(s.sync_timings).length > 0);
        else if (this._songFilter !== 'all') songs = songs.filter((s) => (s.category || 'Worship') === this._songFilter);

        if (q) {
            songs = songs.filter((s) => `${s.title} ${s.artist} ${s.song_key} ${s.category || ''} ${s.tags}`.toLowerCase().includes(q));
        }

        if (songs.length === 0) {
            container.innerHTML = `<p style="color:var(--text-muted); text-align:center; padding:18px;">No songs found. Tap <strong>+ Song</strong> or <strong>Import Chords</strong> to build your songbook.</p>`;
            return;
        }

        container.innerHTML = songs.map((s) => {
            const hasChords = (s.chordpro || '').trim().length > 0;
            const hasAudio = Boolean(s.local_audio_path || s.audio_url);
            const stemBadge = this.getSongStemBadgeText(s);
            const hasStems = Boolean(stemBadge);
            const hasSynced = this.parseSyncArray(s.sync_timings).length > 0;
            const cat = s.category || 'Worship';
            const lastSung = s.last_sung_date ? `Last sung ${this.esc(s.last_sung_date)}` : 'Not yet sung';
            const usage = Number(s.usage_count) || 0;
            return `
                <div class="song-card">
                    <div style="flex:1; min-width:210px;">
                        <strong style="color:var(--text-main); font-size:0.98rem;">${this.esc(s.title)}</strong>
                        <span style="color:var(--text-muted); font-size:0.82rem;"> &mdash; ${this.esc(s.artist || 'Unknown Artist')}</span>
                        <div class="ws-meta-chips">
                            <span class="ws-chip ${this.getCategoryBadgeClass(cat)}">${this.esc(cat)}</span>
                            <span class="ws-chip key">Key: ${this.esc(s.song_key || 'N/A')}</span>
                            ${s.bpm ? `<span class="ws-chip">${this.esc(s.bpm)} BPM</span>` : ''}
                            ${hasChords ? `<span class="ws-chip chords">ChordPro</span>` : ''}
                            ${hasStems ? `<span class="ws-chip stems">${this.esc(stemBadge)}</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
                            ${s.stem_click_path ? `<span class="ws-chip">Click</span>` : ''}
                            ${s.stem_cue_path ? `<span class="ws-chip">MD Cue</span>` : ''}
                            ${hasSynced ? `<span class="ws-chip synced">Synced</span>` : ''}
                            ${s.youtube_url ? `<span class="ws-chip yt">YT</span>` : ''}
                            <span class="ws-chip">${lastSung} &middot; ${usage}x</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <button type="button" class="ws-mini-btn studio" data-action="open-studio-song" data-song-id="${Number(s.id)}">${this.renderIcon('play')}<span>Stage Player</span></button>
                        <button type="button" class="ws-mini-btn" data-action="open-song-modal" data-song-id="${Number(s.id)}">${this.renderIcon('sliders')}<span>Edit / Stems</span></button>
                        ${this._data.canDelete ? `<button type="button" class="ws-mini-btn danger" data-action="delete-song" data-song-id="${Number(s.id)}" title="Delete Song">${this.renderIcon('trash')}</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    },

    openSongModal: function(songId, attachSetlistId) {
        const form = document.getElementById('editSongForm');
        if (form) form.reset();
        const s = songId ? (this._data.songs || []).find((x) => x.id === songId) : null;

        document.getElementById('wsSongModalHeading').innerText = s ? `Edit Song — ${s.title}` : 'Add New Song to Songbook';
        document.getElementById('editSongId').value = s ? s.id : '';
        document.getElementById('editSongAttachSetlistId').value = attachSetlistId ? String(attachSetlistId) : '';
        document.getElementById('editSongTitle').value = s ? (s.title || '') : '';
        document.getElementById('editSongArtist').value = s ? (s.artist || '') : '';
        document.getElementById('editSongCategory').value = s ? (s.category || 'Worship') : 'Worship';
        document.getElementById('editSongKey').value = s ? (s.song_key || '') : '';
        document.getElementById('editSongBPM').value = s ? (s.bpm || '') : '';
        document.getElementById('editSongTimeSig').value = s ? (s.time_signature || '4/4') : '4/4';
        document.getElementById('editSongTags').value = s ? (s.tags || '') : '';
        document.getElementById('editSongYoutube').value = s ? (s.youtube_url || '') : '';
        document.getElementById('editSongAudio').value = s ? (s.audio_url || '') : '';
        document.getElementById('editSongChords').value = s ? (s.chord_chart_url || '') : '';
        document.getElementById('editSongArrangement').value = s ? (s.arrangement_notes || '') : '';
        document.getElementById('editSongChordPro').value = s ? (s.chordpro || '') : '';

        const uploadSec = document.getElementById('wsSongMediaUploadSection');
        if (s) {
            uploadSec.style.display = 'block';
            this.renderMediaUploadSlots(s);
        } else {
            uploadSec.style.display = 'none';
        }
        document.getElementById('wsUploadStatusMsg').innerText = '';
        document.getElementById('editSongModal').classList.add('active');
    },

    closeSongModal: function() {
        document.getElementById('editSongModal').classList.remove('active');
    },
    closeEditSongModal: function() { this.closeSongModal(); },

    insertChordTag: function(text) {
        const ta = document.getElementById('editSongChordPro');
        if (!ta) return;
        const start = ta.selectionStart || 0;
        const end = ta.selectionEnd || 0;
        ta.value = ta.value.slice(0, start) + text + ta.value.slice(end);
        ta.focus();
        ta.selectionStart = ta.selectionEnd = start + text.length;
    },

    insertSampleChordPro: function() {
        const ta = document.getElementById('editSongChordPro');
        if (!ta) return;
        if (ta.value.trim() && !window.confirm('Append sample ChordPro format at the end?')) return;
        const sample = `{comment: Verse 1}\n[G]I love You, Lord, oh Your [C]mercy never [G]fails me\n[D/F#]All my [Em7]days, I've been [C]held in Your [D]hands\n\n{comment: Chorus}\n[C]All my life You have [G]been faithful\n[C]All my life You have [G]been so, so [D]good\n[C]With every breath that I [G]am [D/F#]a - [Em7]ble\nOh, I will [C]sing of the [D]goodness of [G]God\n`;
        ta.value = ta.value.trim() ? (ta.value.trim() + '\n\n' + sample) : sample;
    },

    saveSong: async function(e) {
        e.preventDefault();
        if (!this.guardOnlineWrite('Save song')) return;
        const id = document.getElementById('editSongId').value;
        const attachSetlistId = Number(document.getElementById('editSongAttachSetlistId').value) || 0;
        const payload = {
            title: document.getElementById('editSongTitle').value,
            artist: document.getElementById('editSongArtist').value,
            category: document.getElementById('editSongCategory').value,
            song_key: document.getElementById('editSongKey').value,
            bpm: document.getElementById('editSongBPM').value,
            time_signature: document.getElementById('editSongTimeSig').value,
            tags: document.getElementById('editSongTags').value,
            youtube_url: document.getElementById('editSongYoutube').value,
            audio_url: document.getElementById('editSongAudio').value,
            chord_chart_url: document.getElementById('editSongChords').value,
            arrangement_notes: document.getElementById('editSongArrangement').value,
            chordpro: document.getElementById('editSongChordPro').value
        };

        const resp = await this.api(id ? `/api/worship/v2/songs/${id}` : '/api/worship/v2/songs', {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to save song.');

        if (!id && attachSetlistId && resp.data && resp.data.id) {
            await this.api(`/api/worship/v2/setlists/${attachSetlistId}/songs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ song_id: resp.data.id })
            });
        }

        await this.loadModule();
        if (!id && resp.data && resp.data.song) {
            this.openSongModal(resp.data.song.id, 0);
            document.getElementById('wsUploadStatusMsg').innerText = attachSetlistId
                ? 'Song saved & added to setlist! Upload a practice MP3 or 8-track stems / Click / MD Cue below if needed.'
                : 'Song saved! You can now upload a practice MP3 or 8-track stems / Click / MD Cue below (or close this window).';
        } else {
            this.closeSongModal();
        }
    },

    deleteSong: function(id) {
        if (!this.guardOnlineWrite('Delete song')) return;
        this.confirmAction('Permanently delete this song and its uploaded practice audio/stems?', async () => {
            const resp = await this.api(`/api/worship/v2/songs/${id}`, { method: 'DELETE' });
            if (resp.ok) await this.loadModule();
        });
    },

    renderMediaUploadSlots: function(song) {
        const box = document.getElementById('wsMediaUploadSlots');
        if (!box) return;
        const slots = [
            { key: 'main',   icon: 'music',     kind: 'main',    label: 'Full Practice Track (MP3/WAV)',                                     col: 'local_audio_path' },
            { key: 'vocals', icon: 'mic',       kind: 'stem',    label: 'Stem 1: Vocals',                                                    col: 'stem_vocals_path' },
            { key: 'drums',  icon: 'drums',     kind: 'stem',    label: 'Stem 2: Drums',                                                     col: 'stem_drums_path' },
            { key: 'bass',   icon: 'bass',      kind: 'stem',    label: 'Stem 3: Bass',                                                      col: 'stem_bass_path' },
            { key: 'guitar', icon: 'guitar',    kind: 'stem',    label: 'Stem 4: Guitar',                                                    col: 'stem_guitar_path' },
            { key: 'piano',  icon: 'piano',     kind: 'stem',    label: 'Stem 5: Piano',                                                     col: 'stem_piano_path' },
            { key: 'other',  icon: 'sliders',   kind: 'stem',    label: 'Stem 6: Other (Pads / Synth / Strings)',                            col: 'stem_other_path' },
            { key: 'click',  icon: 'metronome', kind: 'utility', label: 'Track 7: Custom Click Audio (Optional — overrides built-in BPM click)', col: 'stem_click_path' },
            { key: 'cue',    icon: 'cue',       kind: 'utility', label: 'Track 8: Custom MD Cue / Guide Track (Optional — plays alongside/replaces spoken cues)', col: 'stem_cue_path' }
        ];

        box.innerHTML = slots.map((sl) => {
            const has = Boolean(song[sl.col]);
            const extraCls = sl.kind === 'utility' ? 'is-utility' : (sl.kind === 'main' ? 'is-main' : '');
            return `
                <div class="ws-upload-slot ${extraCls} ${has ? 'has-file' : ''}" data-upload-slot="${this.esc(sl.key)}">
                    <div class="ws-upload-slot-head">
                        <span class="ws-upload-slot-title">${this.renderIcon(sl.icon)}<span>${this.esc(sl.label)}</span></span>
                        ${sl.kind === 'utility' ? '<span class="ws-upload-bypass-tag">Pitch Bypass</span>' : ''}
                    </div>
                    <div class="ws-upload-slot-status ${has ? 'is-ready' : ''}">
                        ${has ? `${this.renderIcon('check')}<span>Uploaded on FOG Server</span>` : 'Not uploaded yet'}
                    </div>
                    <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
                        <label class="ws-mini-btn studio" style="cursor:pointer;">
                            ${has ? 'Replace' : 'Upload File'}
                            <input type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" style="display:none;" data-action="upload-media-slot" data-song-id="${Number(song.id)}" data-slot="${this.esc(sl.key)}">
                        </label>
                        ${has ? `<button type="button" class="ws-mini-btn danger" data-action="delete-media-slot" data-song-id="${Number(song.id)}" data-slot="${this.esc(sl.key)}">Remove</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    },

    uploadMediaSlot: async function(songId, slot, input) {
        if (!this.guardOnlineWrite('Upload audio')) return;
        const file = input && input.files && input.files[0];
        if (!file) return;
        if (file.size > 29 * 1024 * 1024) return alert('File exceeds 29MB limit. Use compressed MP3 (128-192kbps) for fast mobile streaming.');

        const msg = document.getElementById('wsUploadStatusMsg');
        msg.innerText = `Uploading "${file.name}" (${(file.size / 1024 / 1024).toFixed(1)} MB)...`;

        try {
            const res = await fetch(`/api/worship/v2/songs/${songId}/upload-media?slot=${encodeURIComponent(slot)}`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'X-Filename': encodeURIComponent(file.name || 'track.mp3')
                },
                body: file
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Upload failed.');
            msg.innerText = `Uploaded "${file.name}" successfully!`;
            await this.loadModule();
            if (data.song) this.renderMediaUploadSlots(data.song);
        } catch (err) {
            msg.innerText = `Upload error: ${err.message}`;
        } finally {
            input.value = '';
        }
    },

    deleteMediaSlot: async function(songId, slot) {
        if (!this.guardOnlineWrite('Remove audio')) return;
        const resp = await this.api(`/api/worship/v2/songs/${songId}/media/${slot}`, { method: 'DELETE' });
        if (!resp.ok) return alert('Failed to remove file.');
        await this.loadModule();
        if (resp.data && resp.data.song) this.renderMediaUploadSlots(resp.data.song);
    },

    // ==========================================================================
    // MUSIC THEORY ENGINE + CHORDPRO SHEET + SECTION RIBBON + SYNC LINES
    // ==========================================================================
    noteToIndex: function(note) {
        if (!note) return -1;
        const clean = String(note).trim();
        const sIdx = this._SHARPS.indexOf(clean);
        if (sIdx !== -1) return sIdx;
        return this._FLATS.indexOf(clean);
    },

    parseKeyRoot: function(keyStr) {
        if (!keyStr) return { root: 'C', minor: false, idx: 0 };
        const m = String(keyStr).trim().match(/^([A-G][#b]?)(m)?/i);
        if (!m) return { root: 'C', minor: false, idx: 0 };
        const root = m[1].charAt(0).toUpperCase() + (m[1].slice(1) || '');
        return { root, minor: Boolean(m[2]), idx: Math.max(0, this.noteToIndex(root)) };
    },

    semitoneDiff: function(fromKey, toKey) {
        if (!fromKey || !toKey) return 0;
        const a = this.parseKeyRoot(fromKey).idx;
        const b = this.parseKeyRoot(toKey).idx;
        let d = (b - a + 12) % 12;
        if (d > 6) d -= 12;
        return d;
    },

    formatKeyName: function(baseKey, semitones) {
        const parsed = this.parseKeyRoot(baseKey);
        const targetIdx = (parsed.idx + semitones + 120) % 12;
        const sharpName = this._SHARPS[targetIdx] + (parsed.minor ? 'm' : '');
        const flatName = this._FLATS[targetIdx] + (parsed.minor ? 'm' : '');
        return this._FLAT_KEYS.has(flatName) ? flatName : sharpName;
    },

    transposeChordToken: function(chord, semitones, useFlats) {
        const scale = useFlats ? this._FLATS : this._SHARPS;
        return chord.replace(/([A-G][#b]?)/g, (match) => {
            const idx = this.noteToIndex(match);
            if (idx === -1) return match;
            return scale[(idx + semitones + 120) % 12];
        });
    },

    chordToNashville: function(chord, keyRootIdx) {
        return chord.replace(/([A-G][#b]?)/g, (match) => {
            const idx = this.noteToIndex(match);
            if (idx === -1) return match;
            const degree = (idx - keyRootIdx + 120) % 12;
            return this._NASHVILLE[degree];
        });
    },

    parseSyncArray: function(raw) {
        if (!raw) return [];
        let arr = raw;
        if (typeof raw === 'string') {
            try { arr = JSON.parse(raw); } catch (_) { return []; }
        }
        if (!Array.isArray(arr)) return [];
        return arr
            .filter((x) => x && Number.isInteger(Number(x.lineIdx)) && Number.isFinite(Number(x.time)))
            .map((x) => ({ lineIdx: Number(x.lineIdx), time: Number(x.time) }))
            .sort((a, b) => a.lineIdx - b.lineIdx);
    },

    renderChordProSheet: function() {
        const sheet = document.getElementById('wsStudioChordSheet');
        if (!sheet) return;
        const st = this._studio;
        const song = st.song;
        if (!song) return;

        const targetKey = this.formatKeyName(st.baseKey, st.transpose);
        const capoKey = this.formatKeyName(st.baseKey, st.transpose - st.capo);
        const useFlats = this._FLAT_KEYS.has(capoKey);
        const targetRootIdx = this.parseKeyRoot(targetKey).idx;

        const keyBadge = document.getElementById('wsStudioKeyDisplay');
        if (keyBadge) keyBadge.innerText = targetKey;
        const dockKey = document.getElementById('wsDockKeyText');
        if (dockKey) dockKey.innerText = targetKey;

        const capoBadge = document.getElementById('wsStudioCapoShape');
        if (capoBadge) {
            if (st.capo > 0) {
                capoBadge.style.display = 'inline-block';
                capoBadge.innerText = `Capo ${st.capo} (${capoKey})`;
            } else {
                capoBadge.style.display = 'none';
                capoBadge.innerText = '';
            }
        }

        sheet.style.fontSize = st.fontSize + 'px';
        sheet.classList.toggle('lyrics-only', st.view === 'lyrics');

        const raw = this.cleanTextEntities(song.chordpro || '').trim();
        st.sections = [];
        st.syncableLineIndices = [];
        st.syncableLinesMeta = [];

        if (!raw) {
            this.renderSectionRibbon();
            sheet.innerHTML = `
                <div style="text-align:center; padding:32px; font-family:system-ui,sans-serif;">
                    <p style="color:#78716C; margin-bottom:12px;">No ChordPro chart added for <strong>${this.esc(song.title)}</strong> yet.</p>
                    <button type="button" class="btn btn-primary btn-sm" data-action="edit-studio-song">${this.renderIcon('edit')}<span>Add Chords &amp; Lyrics</span></button>
                </div>
            `;
            return;
        }

        const activeTimings = st.syncRecording ? st.syncDraftTimings : st.syncTimings;
        const syncMap = new Map(activeTimings.map((t) => [t.lineIdx, t.time]));

        const lines = raw.split(/\r?\n/);
        const htmlLines = lines.map((line, lineIdx) => {
            const trimmed = line.trim();
            if (!trimmed) return `<div style="height:10px;"></div>`;

            const dirMatch = trimmed.match(/^\{(?:comment|c|soc|title|subtitle)\s*:\s*(.+?)\}$/i);
            if (dirMatch) {
                const secIdx = st.sections.length;
                st.sections.push({ idx: secIdx, name: dirMatch[1].trim(), lineIdx });
                return `<div data-section-idx="${secIdx}"><span class="ws-chord-section">${this.esc(dirMatch[1])}</span></div>`;
            }
            if (/^\[(?:verse|chorus|pre-?chorus|bridge|intro|outro|interlude|tag|ending|instrumental|refrain|vamp).*?\]$/i.test(trimmed)) {
                const label = trimmed.slice(1, -1).trim();
                const secIdx = st.sections.length;
                st.sections.push({ idx: secIdx, name: label, lineIdx });
                return `<div data-section-idx="${secIdx}"><span class="ws-chord-section">${this.esc(label)}</span></div>`;
            }

            st.syncableLineIndices.push(lineIdx);
            const plainLyric = line.replace(/\[[^\]]+\]/g, '').trim() || line.trim();
            st.syncableLinesMeta.push({ lineIdx, text: plainLyric.slice(0, 48) });
            const parts = line.split(/(\[[^\]]+\])/g);
            let segs = [];
            let pendingChord = '';
            for (const part of parts) {
                if (!part) continue;
                if (part.startsWith('[') && part.endsWith(']')) {
                    if (pendingChord) segs.push({ chord: pendingChord, lyric: ' ' });
                    pendingChord = part.slice(1, -1).trim();
                } else {
                    segs.push({ chord: pendingChord, lyric: part });
                    pendingChord = '';
                }
            }
            if (pendingChord) segs.push({ chord: pendingChord, lyric: ' ' });

            const hasTime = syncMap.has(lineIdx);
            const syncTime = hasTime ? syncMap.get(lineIdx) : null;
            const isActive = st.activeSyncLineIdx === lineIdx;
            const isEditing = st.inlineNudgeLineIdx === lineIdx;
            const isNext = st.syncRecording && (st.syncableLineIndices.length - 1 === st.syncNextCursor);
            const lineCls = [
                'ws-chord-line',
                hasTime ? 'is-synced' : '',
                isActive ? 'is-active-sync active-line' : '',
                isEditing ? 'ws-line-editing' : '',
                isNext ? 'is-next-stamp' : ''
            ].filter(Boolean).join(' ');

            return `<div class="${lineCls}" data-line-idx="${lineIdx}"${hasTime ? ` data-sync-time="${syncTime}"` : ''}>${hasTime ? `<span class="ws-line-ts">${this.esc(this.fmtLinePillTime(syncTime))}</span>` : ''}${segs.map((seg) => {
                let displayChord = '';
                let shapeChord = '';
                let soundingChord = '';
                if (seg.chord) {
                    soundingChord = this.transposeChordToken(seg.chord, st.transpose, useFlats);
                    shapeChord = this.transposeChordToken(seg.chord, st.transpose - st.capo, useFlats);
                    if (st.view === 'nashville') {
                        displayChord = this.chordToNashville(soundingChord, targetRootIdx);
                    } else {
                        displayChord = shapeChord;
                    }
                }
                const clickable = Boolean(shapeChord) && st.view !== 'lyrics';
                return `<span class="ws-chord-seg"><span class="ws-chord-token${clickable ? ' is-clickable' : ''}"${clickable ? ` data-chord="${this.esc(shapeChord)}" data-sounding="${this.esc(soundingChord)}"` : ''}>${this.esc(displayChord || '\u00A0')}</span><span class="ws-lyric-token">${this.esc(seg.lyric)}</span></span>`;
            }).join('')}</div>`;
        });

        sheet.innerHTML = htmlLines.join('');
        this.renderSectionRibbon();
    },

    parseRegionsArray: function(raw) {
        if (!raw) return [];
        let arr = raw;
        if (typeof raw === 'string') {
            try { arr = JSON.parse(raw); } catch (_) { return []; }
        }
        if (!Array.isArray(arr)) return [];
        const validModes = new Set(['continue', 'repeat_once', 'repeat', 'skip', 'pause']);
        return arr
            .filter((r) => r && typeof r === 'object' && r.name)
            .map((r, i) => ({
                id: String(r.id || `reg_${i + 1}`),
                name: String(r.name).trim().slice(0, 60),
                start: Math.max(0, Math.round((Number(r.start) || 0) * 100) / 100),
                end: Math.max(Number(r.start) || 0, Math.round((Number(r.end) || 0) * 100) / 100),
                color: /^#[0-9a-fA-F]{6}$/.test(String(r.color || '')) ? String(r.color) : this.getDefaultRegionColor(r.name),
                mode: validModes.has(r.mode) ? r.mode : 'continue'
            }))
            .sort((a, b) => a.start - b.start);
    },

    getDefaultRegionColor: function(name) {
        const lower = String(name || '').toLowerCase();
        if (/intro|interlude/.test(lower)) return '#0EA5E9';
        if (/pre-?chorus/.test(lower)) return '#8B5CF6';
        if (/chorus|refrain/.test(lower)) return '#EA580C';
        if (/bridge|vamp/.test(lower)) return '#E11D48';
        if (/outro|ending|tag/.test(lower)) return '#10B981';
        return '#3B82F6';
    },

    deriveDefaultRegions: function(sections, syncTimings, durationSec) {
        if (!Array.isArray(sections) || sections.length === 0) return [];
        const dur = Math.max(30, Number(durationSec) || 240);
        const timings = Array.isArray(syncTimings) ? syncTimings : [];
        const rawStarts = sections.map((sec, idx) => {
            const firstSync = timings.find((t) => t.lineIdx > sec.lineIdx);
            if (firstSync && Number.isFinite(firstSync.time)) return firstSync.time;
            return Math.round(((dur / sections.length) * idx) * 10) / 10;
        });
        return sections.map((sec, idx) => {
            const start = rawStarts[idx];
            const nextStart = (idx + 1 < rawStarts.length && rawStarts[idx + 1] > start)
                ? rawStarts[idx + 1]
                : dur;
            return {
                id: `reg_${idx + 1}`,
                name: sec.name,
                start: Math.max(0, Math.round(start * 100) / 100),
                end: Math.max(start + 1, Math.round(nextStart * 100) / 100),
                color: this.getDefaultRegionColor(sec.name),
                mode: 'continue',
                sectionIdx: sec.idx
            };
        });
    },

    syncRegionsToEngine: function() {
        const st = this._studio;
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.setRegions === 'function') {
            window.WorshipAudioEngine.setRegions(st.regions || []);
        }
        this.renderSectionRibbon();
        this.renderRegionsEditor();
        this.renderStageLiveUi();
    },

    getRegionModeBadgeText: function(mode) {
        if (mode === 'repeat_once') return '1x';
        if (mode === 'repeat') return '\u221E';
        if (mode === 'skip') return 'Skip';
        if (mode === 'pause') return 'Pause';
        return '';
    },

    renderSectionRibbon: function() {
        const ribbon = document.getElementById('wsStageSectionRibbon');
        if (!ribbon) return;
        const st = this._studio;
        const items = (st.regions && st.regions.length > 0)
            ? st.regions
            : (st.sections || []).map((s, idx) => ({
                id: `sec_${idx}`,
                name: s.name,
                color: this.getDefaultRegionColor(s.name),
                mode: 'continue'
            }));

        if (items.length === 0) {
            ribbon.style.display = 'none';
            ribbon.innerHTML = '';
            return;
        }

        ribbon.style.display = 'flex';
        const armedIdx = st.armedRegionIdx;
        const activeIdx = st.activeRegionIdx >= 0 ? st.activeRegionIdx : st.activeSectionIdx;
        const armedItem = (armedIdx >= 0 && items[armedIdx]) ? items[armedIdx] : null;

        ribbon.innerHTML = items.map((reg, idx) => {
            const isArmed = armedIdx === idx;
            const isActive = activeIdx === idx;
            const modeTag = isArmed ? 'NEXT' : this.getRegionModeBadgeText(reg.mode);
            const cls = [
                'ws-section-pill',
                isActive ? 'active' : '',
                isArmed ? 'is-armed' : '',
                reg.mode === 'skip' ? 'mode-skip' : ''
            ].filter(Boolean).join(' ');
            return `
                <button type="button" class="${cls}" style="--ws-reg-color:${this.esc(reg.color || '#3B82F6')};" data-action="jump-section" data-region-idx="${idx}" data-section-idx="${idx}" title="Tap to Arm (or cycle mode on current) · Double-tap for Instant Jump">
                    <span>${this.esc(reg.name)}</span>
                    ${modeTag ? `<span class="ws-reg-mode-tag">${this.esc(modeTag)}</span>` : ''}
                </button>
            `;
        }).join('') + (armedItem ? `
            <span class="ws-armed-bar-pill">
                <span>NEXT: ${this.esc(armedItem.name.toUpperCase())}</span>
                <button type="button" class="ws-armed-bar-btn" data-action="jump-region-now" data-region-idx="${armedIdx}">Jump Now</button>
                <button type="button" class="ws-armed-bar-btn cancel" data-action="cancel-armed-region">&times;</button>
            </span>
        ` : '');
    },

    scrollToSectionByNameOrIdx: function(idx, name) {
        const st = this._studio;
        const sheet = document.getElementById('wsStudioChordSheet');
        if (!sheet) return;
        let secIdx = -1;
        if (name) {
            const lower = String(name).trim().toLowerCase();
            const found = (st.sections || []).find((s) => s.name.toLowerCase() === lower);
            if (found) secIdx = found.idx;
        }
        if (secIdx < 0 && st.sections && st.sections[idx]) secIdx = idx;
        if (secIdx >= 0) {
            st.activeSectionIdx = secIdx;
            const targetEl = sheet.querySelector(`[data-section-idx="${secIdx}"]`);
            if (targetEl) sheet.scrollTo({ top: Math.max(0, targetEl.offsetTop - 16), behavior: 'smooth' });
        }
    },

    handleRegionPadTap: async function(idx) {
        const st = this._studio;
        const regions = st.regions || [];
        if (!regions[idx]) {
            this.jumpToSection(idx, true);
            return;
        }

        const eng = window.WorshipAudioEngine;
        const engState = eng ? eng.getState() : { isPlaying: false };
        const reg = regions[idx];

        if (!engState.isPlaying) {
            st.activeRegionIdx = idx;
            st.armedRegionIdx = -1;
            if (eng) await eng.armRegion(idx);
            this.scrollToSectionByNameOrIdx(idx, reg.name);
            this.renderSectionRibbon();
            if (this._live.mode === 'host') {
                this.broadcastLiveState({
                    sectionIdx: idx,
                    sectionName: reg.name,
                    activeRegionIdx: idx,
                    activeRegionName: reg.name,
                    armedRegionIdx: -1,
                    armedRegionName: '',
                    playheadSec: reg.start
                });
            }
            return;
        }

        // Playing: tapping the CURRENTLY playing region cycles its live mode
        if (st.activeRegionIdx === idx) {
            const cycle = ['continue', 'repeat_once', 'repeat', 'pause'];
            const nextMode = cycle[(cycle.indexOf(reg.mode || 'continue') + 1) % cycle.length];
            reg.mode = nextMode;
            if (eng) eng.setRegionMode(idx, nextMode);
            this.renderSectionRibbon();
            this.renderRegionsEditor();
            const labelMap = { continue: 'Continue', repeat_once: 'Repeat Once', repeat: 'Repeat Loop', pause: 'Pause After' };
            this.showLiveCueToast(`${reg.name}: ${labelMap[nextMode] || nextMode}`);
            if (nextMode === 'repeat' || nextMode === 'repeat_once') {
                this.speakVoiceCue(`Repeat ${reg.name}`, 'cue');
            }
            if (this._live.mode === 'host') {
                const modesMap = {};
                regions.forEach((r) => { modesMap[r.id] = r.mode; });
                this.broadcastLiveState({ regionModes: modesMap, cueText: `${reg.name}: ${labelMap[nextMode]}`, cueVoice: nextMode !== 'continue' });
            }
            return;
        }

        // Playing & tapping a DIFFERENT region -> ARM it for seamless quantized transition
        st.armedRegionIdx = idx;
        if (eng) await eng.armRegion(idx);
        this.renderSectionRibbon();
        this.showLiveCueToast(`NEXT: ${reg.name.toUpperCase()}`, true);
        this.speakVoiceCue(reg.name, 'arm');
        if (this._live.mode === 'host') {
            this.broadcastLiveState({
                armedRegionIdx: idx,
                armedRegionName: reg.name,
                cueText: `NEXT: ${reg.name}`,
                cueVoice: true
            });
        }
    },

    jumpToRegionNow: async function(idx) {
        const st = this._studio;
        const reg = (st.regions || [])[idx];
        if (!reg) return;
        st.armedRegionIdx = -1;
        st.activeRegionIdx = idx;
        if (window.WorshipAudioEngine) await window.WorshipAudioEngine.jumpToRegionNow(idx);
        this.scrollToSectionByNameOrIdx(idx, reg.name);
        this.renderSectionRibbon();
        this.showLiveCueToast(`Jumped to ${reg.name}`);
        if (this._live.mode === 'host') {
            this.broadcastLiveState({
                sectionIdx: idx,
                sectionName: reg.name,
                activeRegionIdx: idx,
                activeRegionName: reg.name,
                armedRegionIdx: -1,
                armedRegionName: '',
                playheadSec: reg.start
            });
        }
    },

    cancelArmedRegion: function() {
        this._studio.armedRegionIdx = -1;
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.clearArmedRegion();
        this.renderSectionRibbon();
        if (this._live.mode === 'host') {
            this.broadcastLiveState({ armedRegionIdx: -1, armedRegionName: '' });
        }
    },

    speakVoiceCue: function(text, cueType) {
        if (!text) return;
        const gain = (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getCueGain === 'function')
            ? window.WorshipAudioEngine.getCueGain()
            : 0.85;
        if (gain <= 0.005) return;
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.playCueTone === 'function') {
            window.WorshipAudioEngine.playCueTone(cueType || 'cue');
        }
        try {
            if (typeof window !== 'undefined' && window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined') {
                window.speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(String(text));
                u.volume = Math.max(0.05, Math.min(1, gain));
                u.rate = 1.08;
                u.pitch = 1.0;
                window.speechSynthesis.speak(u);
            }
        } catch (_) {}
    },

    jumpToSection: function(sectionIdx, shouldBroadcast) {
        const sec = (this._studio.sections || [])[sectionIdx];
        if (!sec) return;
        this._studio.activeSectionIdx = sectionIdx;
        const sheet = document.getElementById('wsStudioChordSheet');
        const targetEl = sheet ? sheet.querySelector(`[data-section-idx="${sectionIdx}"]`) : null;
        if (targetEl && sheet) {
            sheet.scrollTo({ top: Math.max(0, targetEl.offsetTop - 16), behavior: 'smooth' });
        }
        this.renderSectionRibbon();
        if (shouldBroadcast && this._live.mode === 'host') {
            this.broadcastLiveState({ sectionIdx, sectionName: sec.name });
        }
    },

    // ==========================================================================
    // BEGINNER OFFLINE GUITAR & PIANO CHORD SVG DIAGRAM HELPER
    // ==========================================================================
    parseChordFormula: function(chordName) {
        const raw = String(chordName || '').trim();
        const m = raw.match(/^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/);
        if (!m) return null;
        const root = m[1];
        const qual = (m[2] || '').trim();
        const bass = m[3] || '';
        const rootIdx = this.noteToIndex(root);
        if (rootIdx === -1) return null;

        let intervals = [0, 4, 7]; // major triad
        if (/^m(?!aj)/i.test(qual) || qual.startsWith('min')) {
            intervals = [0, 3, 7];
            if (/7/.test(qual)) intervals.push(10);
            if (/9/.test(qual)) intervals.push(14);
        } else if (/dim/i.test(qual)) {
            intervals = [0, 3, 6];
            if (/7/.test(qual)) intervals.push(9);
        } else if (/aug|\+/i.test(qual)) {
            intervals = [0, 4, 8];
        } else if (/sus2/i.test(qual)) {
            intervals = [0, 2, 7];
        } else if (/sus4|sus$/i.test(qual)) {
            intervals = [0, 5, 7];
        } else if (/^5$/.test(qual)) {
            intervals = [0, 7];
        } else {
            if (/maj7|M7/.test(qual)) intervals.push(11);
            else if (/7/.test(qual)) intervals.push(10);
            if (/add9|9/.test(qual)) intervals.push(14);
            if (/6/.test(qual)) intervals.push(9);
        }

        const bassIdx = bass ? this.noteToIndex(bass) : -1;
        return { raw, root, rootIdx, qual, bass, bassIdx, intervals };
    },

    getGuitarVoicing: function(chordName) {
        const clean = String(chordName || '').trim();
        if (this._GUITAR_VOICINGS[clean]) return this._GUITAR_VOICINGS[clean];

        const parsed = this.parseChordFormula(clean);
        if (!parsed) return [-1, -1, -1, -1, -1, -1];

        // Normalize flats/sharps for dictionary lookup
        const sharpRoot = this._SHARPS[parsed.rootIdx];
        const flatRoot = this._FLATS[parsed.rootIdx];
        const candidates = [
            sharpRoot + parsed.qual + (parsed.bass ? '/' + parsed.bass : ''),
            flatRoot + parsed.qual + (parsed.bass ? '/' + parsed.bass : ''),
            sharpRoot + parsed.qual,
            flatRoot + parsed.qual
        ];
        for (const c of candidates) {
            if (this._GUITAR_VOICINGS[c]) return this._GUITAR_VOICINGS[c];
        }

        // Algorithmic barre fallback (E-shape on string 6 or A-shape on string 5)
        const isMinor = /^m(?!aj)/i.test(parsed.qual) || parsed.qual.startsWith('min');
        const isDom7 = /7/.test(parsed.qual) && !/maj7/i.test(parsed.qual);
        const fretE = (parsed.rootIdx - 4 + 12) % 12; // E=4
        const fretA = (parsed.rootIdx - 9 + 12) % 12; // A=9

        if (fretE > 0 && fretE <= 7) {
            const base = isMinor ? (isDom7 ? [0, 2, 0, 0, 0, 0] : [0, 2, 2, 0, 0, 0])
                : (isDom7 ? [0, 2, 0, 1, 0, 0] : [0, 2, 2, 1, 0, 0]);
            return base.map((f) => f + fretE);
        }
        const fA = fretA === 0 ? 0 : fretA;
        const baseA = isMinor ? (isDom7 ? [-1, 0, 2, 0, 1, 0] : [-1, 0, 2, 2, 1, 0])
            : (isDom7 ? [-1, 0, 2, 0, 2, 0] : [-1, 0, 2, 2, 2, 0]);
        return baseA.map((f) => (f < 0 ? -1 : f + fA));
    },

    buildGuitarSvg: function(chordName) {
        const frets = this.getGuitarVoicing(chordName);
        const positive = frets.filter((f) => f > 0);
        const maxFret = positive.length ? Math.max(...positive) : 4;
        const minFret = positive.length ? Math.min(...positive) : 1;
        const baseFret = maxFret > 5 ? minFret : 1;

        const w = 132;
        const h = 138;
        const left = 24;
        const top = 24;
        const strGap = 18;
        const fretGap = 20;
        const gridW = strGap * 5;
        const gridH = fretGap * 5;

        let svg = `<svg viewBox="0 0 ${w} ${h}" width="132" height="138" aria-label="Guitar diagram for ${this.esc(chordName)}">`;
        // Nut or base fret label
        if (baseFret === 1) {
            svg += `<rect x="${left}" y="${top - 3}" width="${gridW}" height="4" fill="currentColor" rx="1"/>`;
        } else {
            svg += `<text x="${left - 18}" y="${top + 14}" font-size="11" font-weight="800" fill="#EA580C">${baseFret}fr</text>`;
        }
        // Horizontal fret lines
        for (let r = 0; r <= 5; r++) {
            const y = top + r * fretGap;
            svg += `<line x1="${left}" y1="${y}" x2="${left + gridW}" y2="${y}" stroke="currentColor" stroke-opacity="0.35" stroke-width="1.2"/>`;
        }
        // Vertical strings
        for (let s = 0; s < 6; s++) {
            const x = left + s * strGap;
            svg += `<line x1="${x}" y1="${top}" x2="${x}" y2="${top + gridH}" stroke="currentColor" stroke-opacity="0.55" stroke-width="${1.6 - s * 0.14}"/>`;
        }
        // Finger dots / open / muted markers
        for (let s = 0; s < 6; s++) {
            const x = left + s * strGap;
            const f = frets[s];
            if (f < 0) {
                svg += `<text x="${x}" y="${top - 8}" text-anchor="middle" font-size="11" font-weight="800" fill="#EF4444">&#x00D7;</text>`;
            } else if (f === 0) {
                svg += `<circle cx="${x}" cy="${top - 11}" r="4" fill="none" stroke="#10B981" stroke-width="1.8"/>`;
            } else {
                const rel = f - baseFret + 1;
                if (rel >= 1 && rel <= 5) {
                    const cy = top + (rel - 0.5) * fretGap;
                    svg += `<circle cx="${x}" cy="${cy}" r="6.2" fill="#EA580C"/>`;
                }
            }
        }
        svg += `</svg>`;
        return svg;
    },

    buildPianoSvg: function(chordName) {
        const parsed = this.parseChordFormula(chordName);
        const activePitchClasses = new Set();
        const rootPc = parsed ? parsed.rootIdx : -1;
        const bassPc = parsed && parsed.bassIdx >= 0 ? parsed.bassIdx : -1;
        if (parsed) {
            parsed.intervals.forEach((iv) => activePitchClasses.add((parsed.rootIdx + iv) % 12));
            if (bassPc >= 0) activePitchClasses.add(bassPc);
        }

        // 2 octaves (14 white keys)
        const whiteNotes = [0, 2, 4, 5, 7, 9, 11];
        const blackSpecs = [
            { pc: 1, afterWhite: 0 },
            { pc: 3, afterWhite: 1 },
            { pc: 6, afterWhite: 3 },
            { pc: 8, afterWhite: 4 },
            { pc: 10, afterWhite: 5 }
        ];
        const kw = 17;
        const kh = 84;
        const bw = 11;
        const bh = 52;
        const totalW = kw * 14 + 2;

        const keyFill = (pc, isBlack) => {
            if (!activePitchClasses.has(pc)) return isBlack ? '#1E293B' : '#FFFFFF';
            if (pc === rootPc) return '#EA580C';
            if (pc === bassPc) return '#0EA5E9';
            return '#10B981';
        };

        let svg = `<svg viewBox="0 0 ${totalW} ${kh + 16}" width="100%" height="100" aria-label="Piano keyboard for ${this.esc(chordName)}">`;
        // White keys
        for (let oct = 0; oct < 2; oct++) {
            for (let i = 0; i < 7; i++) {
                const x = 1 + (oct * 7 + i) * kw;
                const pc = whiteNotes[i];
                const fill = keyFill(pc, false);
                svg += `<rect x="${x}" y="1" width="${kw - 1}" height="${kh}" rx="2" fill="${fill}" stroke="#94A3B8" stroke-width="1"/>`;
                if (activePitchClasses.has(pc) && oct === 0) {
                    svg += `<text x="${x + kw / 2 - 0.5}" y="${kh - 7}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#FFFFFF">${this.esc(this._SHARPS[pc])}</text>`;
                }
            }
        }
        // Black keys
        for (let oct = 0; oct < 2; oct++) {
            for (const b of blackSpecs) {
                const x = 1 + (oct * 7 + b.afterWhite + 1) * kw - bw / 2 - 0.5;
                const fill = keyFill(b.pc, true);
                svg += `<rect x="${x}" y="1" width="${bw}" height="${bh}" rx="2" fill="${fill}" stroke="#0F172A" stroke-width="0.8"/>`;
            }
        }
        // Note list legend underneath
        const noteNames = Array.from(activePitchClasses).map((pc) => this._SHARPS[pc]).join(' - ');
        svg += `<text x="${totalW / 2}" y="${kh + 13}" text-anchor="middle" font-size="9.5" font-weight="700" fill="currentColor">Notes: ${this.esc(noteNames || '-')}</text>`;
        svg += `</svg>`;
        return svg;
    },

    openChordDiagramPopover: function(shapeChord, soundingChord) {
        const pop = document.getElementById('wsChordDiagramPopover');
        if (!pop) return;
        const capo = this._studio.capo || 0;
        const subtitle = (capo > 0 && soundingChord && soundingChord !== shapeChord)
            ? `Guitar shape (Capo ${capo}) = Sounding ${soundingChord}`
            : 'Beginner Guitar & Piano Reference';

        pop.innerHTML = `
            <div class="ws-chord-popover-head">
                <div>
                    <div class="ws-chord-popover-title">${this.esc(shapeChord)}</div>
                    <div class="ws-chord-popover-sub">${this.esc(subtitle)}</div>
                </div>
                <button type="button" class="ws-mini-btn" data-action="close-chord-popover">&times;</button>
            </div>
            <div class="ws-chord-diagrams-grid">
                <div class="ws-diagram-card">
                    <div class="ws-diagram-label">Guitar${capo > 0 ? ` (Capo ${capo})` : ''}</div>
                    ${this.buildGuitarSvg(shapeChord)}
                </div>
                <div class="ws-diagram-card">
                    <div class="ws-diagram-label">Piano (${this.esc(soundingChord || shapeChord)})</div>
                    ${this.buildPianoSvg(soundingChord || shapeChord)}
                </div>
            </div>
        `;
        pop.style.display = 'block';
    },

    closeChordDiagramPopover: function() {
        const pop = document.getElementById('wsChordDiagramPopover');
        if (pop) pop.style.display = 'none';
    },

    // ==========================================================================
    // 1-PASS TAP-TO-SYNC, PER-LINE TIMESTAMP EDITOR, GLOBAL OFFSET & REGIONS EDITOR
    // ==========================================================================
    toggleSyncRecorder: function() {
        const st = this._studio;
        st.syncRecording = !st.syncRecording;
        const safetyMenu = document.getElementById('wsSafetyLockMenu');
        if (safetyMenu) safetyMenu.style.display = 'none';

        const bar = document.getElementById('wsTapSyncBar') || document.getElementById('wsSyncRecorderBar');
        const toggleBtns = [
            document.getElementById('wsSyncToggleBtn'),
            document.getElementById('wsTopbarTapSyncBtn'),
            document.getElementById('wsMixerTapSyncBtn')
        ];
        if (st.syncRecording) {
            this.cancelLineHoldTimer();
            this.closeLineTimingMenu();
            this.closeInlineTimingNudgeDock();
            st.syncDraftTimings = [];
            st.syncNextCursor = 0;
            if (typeof window !== 'undefined' && window.innerWidth < 900) this.closeToolsDrawer();
            if (bar) bar.style.display = 'block';
            toggleBtns.forEach((b) => { if (b) b.classList.add('active'); });
            this.updateSyncRecorderStatus();
        } else {
            if (bar) bar.style.display = 'none';
            toggleBtns.forEach((b) => { if (b) b.classList.remove('active'); });
        }
        this.renderChordProSheet();
    },

    updateTapSyncClock: function(curTime) {
        const clockEl = document.getElementById('wsTapSyncClock');
        if (clockEl) clockEl.innerText = this.fmtTimePrecise(curTime);
    },

    updateSyncRecorderStatus: function() {
        const el = document.getElementById('wsSyncRecorderStatus');
        const curTime = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().currentTime || 0) : 0;
        this.updateTapSyncClock(curTime);
        if (!el) return;
        const st = this._studio;
        const total = st.syncableLineIndices.length;
        const stamped = st.syncDraftTimings.length;
        if (st.syncNextCursor >= total && total > 0) {
            el.innerText = `Line ${total} / ${total} stamped! Tap "Save Sync" to save.`;
        } else {
            const nextMeta = st.syncableLinesMeta && st.syncableLinesMeta[st.syncNextCursor];
            const snippet = nextMeta && nextMeta.text ? ` \u00B7 Next: "${nextMeta.text.slice(0, 34)}"` : '';
            el.innerText = `Line ${Math.min(st.syncNextCursor + 1, total)} / ${total} (${stamped} stamped)${snippet}`;
        }
    },

    stampNextSyncLine: function() {
        const st = this._studio;
        if (!st.syncRecording) return;
        if (st.syncNextCursor >= st.syncableLineIndices.length) return;
        const lineIdx = st.syncableLineIndices[st.syncNextCursor];
        const curTime = window.WorshipAudioEngine
            ? Math.round((window.WorshipAudioEngine.getState().currentTime || 0) * 100) / 100
            : 0;
        const existingIdx = st.syncDraftTimings.findIndex((t) => t.lineIdx === lineIdx);
        if (existingIdx >= 0) st.syncDraftTimings[existingIdx].time = curTime;
        else st.syncDraftTimings.push({ lineIdx, time: curTime });
        st.syncDraftTimings.sort((a, b) => a.lineIdx - b.lineIdx);
        st.activeSyncLineIdx = lineIdx;
        st.syncNextCursor++;
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        const sheet = document.getElementById('wsStudioChordSheet');
        const nextIdx = st.syncableLineIndices[st.syncNextCursor];
        if (sheet && nextIdx !== undefined) {
            const nextEl = sheet.querySelector(`[data-line-idx="${nextIdx}"]`);
            if (nextEl && typeof sheet.scrollTo === 'function') {
                sheet.scrollTo({ top: Math.max(0, nextEl.offsetTop - Math.round((sheet.clientHeight || 400) * 0.32)), behavior: 'smooth' });
            }
        }
    },

    stampSpecificSyncLine: function(lineIdx) {
        const st = this._studio;
        if (!st.syncRecording || !Number.isInteger(lineIdx)) return;
        const pos = st.syncableLineIndices.indexOf(lineIdx);
        if (pos === -1) return;
        const curTime = window.WorshipAudioEngine
            ? Math.round((window.WorshipAudioEngine.getState().currentTime || 0) * 100) / 100
            : 0;
        const existingIdx = st.syncDraftTimings.findIndex((t) => t.lineIdx === lineIdx);
        if (existingIdx >= 0) st.syncDraftTimings[existingIdx].time = curTime;
        else st.syncDraftTimings.push({ lineIdx, time: curTime });
        st.syncDraftTimings.sort((a, b) => a.lineIdx - b.lineIdx);
        st.activeSyncLineIdx = lineIdx;
        st.syncNextCursor = Math.min(st.syncableLineIndices.length, pos + 1);
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        const sheet = document.getElementById('wsStudioChordSheet');
        const nextIdx = st.syncableLineIndices[st.syncNextCursor];
        if (sheet && nextIdx !== undefined) {
            const nextEl = sheet.querySelector(`[data-line-idx="${nextIdx}"]`);
            if (nextEl && typeof sheet.scrollTo === 'function') {
                sheet.scrollTo({ top: Math.max(0, nextEl.offsetTop - Math.round((sheet.clientHeight || 400) * 0.32)), behavior: 'smooth' });
            }
        }
    },

    undoLastSyncLine: function() {
        const st = this._studio;
        if (!st.syncRecording || st.syncDraftTimings.length === 0) return;
        const removed = st.syncDraftTimings.pop();
        const pos = removed ? st.syncableLineIndices.indexOf(removed.lineIdx) : -1;
        st.syncNextCursor = pos >= 0 ? pos : Math.max(0, st.syncNextCursor - 1);
        st.activeSyncLineIdx = st.syncDraftTimings.length > 0 ? st.syncDraftTimings[st.syncDraftTimings.length - 1].lineIdx : -1;
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
    },

    restartSyncRecording: function() {
        const st = this._studio;
        if (!st.syncRecording) return;
        st.syncDraftTimings = [];
        st.syncNextCursor = 0;
        st.activeSyncLineIdx = -1;
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.seek(0);
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) sheet.scrollTop = 0;
    },

    saveSongSyncSettings: async function(opts = {}) {
        const st = this._studio;
        if (!st.song) return false;
        const payload = {};
        if (opts.saveTimings) payload.sync_timings = st.syncTimings;
        if (opts.saveRegions) payload.audio_regions = st.regions;
        if (opts.saveSpeed) payload.scroll_speed = st.scrollSpeed;
        if (opts.saveOffset) payload.sync_offset = st.syncOffset;

        // Always update local offline cache immediately so changes stick even offline
        this.updateCachedSongSyncLocal(st.song.id, {
            sync_timings: opts.saveTimings ? (st.syncTimings.length ? JSON.stringify(st.syncTimings) : null) : st.song.sync_timings,
            audio_regions: opts.saveRegions ? (st.regions.length ? JSON.stringify(st.regions) : null) : st.song.audio_regions,
            scroll_speed: opts.saveSpeed ? st.scrollSpeed : st.song.scroll_speed,
            sync_offset: opts.saveOffset ? st.syncOffset : st.song.sync_offset
        });

        if (this._isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            if (!opts.silent) this.showLiveCueToast('Saved locally (Offline Mode)');
            return true;
        }

        const resp = await this.api(`/api/worship/v2/songs/${st.song.id}/sync`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        if (!resp.ok) {
            if (!opts.silent) alert((resp.data && resp.data.error) || 'Failed to save sync settings.');
            return false;
        }
        if (opts.saveTimings && Array.isArray(resp.data.sync_timings)) {
            st.syncTimings = resp.data.sync_timings;
            st.song.sync_timings = st.syncTimings.length ? JSON.stringify(st.syncTimings) : null;
        }
        if (opts.saveRegions && Array.isArray(resp.data.audio_regions)) {
            st.regions = resp.data.audio_regions;
            st.song.audio_regions = st.regions.length ? JSON.stringify(st.regions) : null;
            this.syncRegionsToEngine();
        }
        if (opts.saveSpeed && typeof resp.data.scroll_speed === 'number') {
            st.scrollSpeed = resp.data.scroll_speed;
            st.song.scroll_speed = st.scrollSpeed;
        }
        if (opts.saveOffset && typeof resp.data.sync_offset === 'number') {
            st.syncOffset = resp.data.sync_offset;
            st.song.sync_offset = st.syncOffset;
        }
        // Re-bind metadata directly in memory (NEVER reload or re-decode active AudioBuffers!)
        this.updateCachedSongSyncLocal(st.song.id, st.song);
        if (opts.saveTimings && !opts.saveRegions && !st.song.audio_regions && Array.isArray(st.sections) && st.sections.length > 0) {
            const engDur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().duration || 240) : 240;
            st.regions = this.deriveDefaultRegions(st.sections, st.syncTimings, engDur);
            this.syncRegionsToEngine();
        }
        if (!opts.silent) this.showLiveCueToast('Saved sync settings!');
        return true;
    },

    saveSyncTimings: async function() {
        const st = this._studio;
        if (!st.song) return;
        st.syncTimings = [...st.syncDraftTimings];
        const ok = await this.saveSongSyncSettings({ saveTimings: true, saveOffset: true, saveSpeed: true });
        if (!ok) return;
        st.syncRecording = false;
        const bar = document.getElementById('wsTapSyncBar') || document.getElementById('wsSyncRecorderBar');
        [
            document.getElementById('wsSyncToggleBtn'),
            document.getElementById('wsTopbarTapSyncBtn'),
            document.getElementById('wsMixerTapSyncBtn')
        ].forEach((b) => { if (b) b.classList.remove('active'); });
        if (bar) bar.style.display = 'none';
        st.activeSyncLineIdx = -1;
        this.renderChordProSheet();
        this.renderTimestampEditor();
        // Immediately bind active highlight to current playhead without reloading audio
        const curTime = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().currentTime || 0) : 0;
        this.syncActiveLineToTime(curTime);
    },

    clearSyncTimings: async function() {
        const st = this._studio;
        if (!st.song) return;
        if (!window.confirm('Clear all saved audio-sync timings for this song?')) return;
        st.syncTimings = [];
        st.syncDraftTimings = [];
        st.syncNextCursor = 0;
        st.activeSyncLineIdx = -1;
        await this.saveSongSyncSettings({ saveTimings: true });
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        this.renderTimestampEditor();
    },

    parseTimeString: function(str) {
        const clean = String(str || '').trim();
        if (!clean) return null;
        if (/^\d+(?:\.\d+)?$/.test(clean)) return Math.max(0, Math.min(7200, parseFloat(clean)));
        const m = clean.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
        if (!m) return null;
        const mins = parseInt(m[1], 10);
        const secs = parseFloat(m[2]);
        if (!Number.isFinite(mins) || !Number.isFinite(secs)) return null;
        return Math.max(0, Math.min(7200, Math.round((mins * 60 + secs) * 100) / 100));
    },

    fmtTimePrecise: function(sec) {
        const totalCenti = Math.max(0, Math.round((Number(sec) || 0) * 100));
        const m = Math.floor(totalCenti / 6000);
        const s = ((totalCenti % 6000) / 100).toFixed(2).padStart(5, '0');
        return `${String(m).padStart(2, '0')}:${s}`;
    },

    fmtLinePillTime: function(sec) {
        const val = Math.max(0, Math.round((Number(sec) || 0) * 100) / 100);
        const hasFraction = Math.abs(val - Math.round(val)) >= 0.005;
        if (!hasFraction) return this.fmtTime(val);
        const totalCenti = Math.round(val * 100);
        const m = Math.floor(totalCenti / 6000);
        const remCenti = totalCenti % 6000;
        const decimals = (remCenti % 10 === 0) ? 1 : 2;
        const padLen = decimals === 1 ? 4 : 5;
        const s = (remCenti / 100).toFixed(decimals).padStart(padLen, '0');
        return `${m}:${s}`;
    },

    upsertLineTimestamp: function(lineIdx, timeSec) {
        const st = this._studio;
        const clamped = Math.max(0, Math.min(7200, Math.round((Number(timeSec) || 0) * 100) / 100));
        const map = new Map(st.syncTimings.map((t) => [t.lineIdx, t.time]));
        map.set(lineIdx, clamped);
        st.syncTimings = Array.from(map.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([idx, time]) => ({ lineIdx: idx, time }));
        this.renderChordProSheet();
        this.renderTimestampEditor();
    },

    setLineTimestampFromInput: function(lineIdx, rawVal) {
        const parsed = this.parseTimeString(rawVal);
        if (parsed === null) {
            this.clearSingleLineTimestamp(lineIdx);
            return;
        }
        this.upsertLineTimestamp(lineIdx, parsed);
    },

    nudgeLineTimestamp: function(lineIdx, delta) {
        const existing = this._studio.syncTimings.find((t) => t.lineIdx === lineIdx);
        const base = existing ? existing.time : (window.WorshipAudioEngine ? window.WorshipAudioEngine.getState().currentTime : 0);
        this.upsertLineTimestamp(lineIdx, Math.max(0, base + delta));
    },

    stampLineNow: function(lineIdx) {
        const cur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().currentTime || 0) : 0;
        this.upsertLineTimestamp(lineIdx, cur);
    },

    clearSingleLineTimestamp: function(lineIdx) {
        this._studio.syncTimings = this._studio.syncTimings.filter((t) => t.lineIdx !== lineIdx);
        this.renderChordProSheet();
        this.renderTimestampEditor();
    },

    // ==========================================================================
    // ON-SCREEN LINE TIMING POP-OUT & FLOATING NUDGE DOCK (V2.8)
    // ==========================================================================
    canOpenInlineTimingEdit: function() {
        const st = this._studio;
        if (!st || !st.song) return false;
        if (st.syncRecording === true) return false;
        if (this.isFollowerSynced() || this._liveMode === 'follower' || (this._live && this._live.mode === 'follower')) return false;
        return true;
    },

    cancelLineHoldTimer: function() {
        if (this._lineHold && this._lineHold.timer) {
            clearTimeout(this._lineHold.timer);
            this._lineHold.timer = null;
        }
        if (this._lineHold) {
            this._lineHold.pointerId = null;
            this._lineHold.lineIdx = -1;
        }
    },

    getLineSnippet: function(lineIdx) {
        const st = this._studio;
        const meta = (st.syncableLinesMeta || []).find((m) => Number(m.lineIdx) === Number(lineIdx));
        if (meta && meta.text) return meta.text;
        return `Line ${Number(lineIdx) + 1}`;
    },

    openLineTimingMenu: function(lineIdx, posOpts) {
        if (!this.canOpenInlineTimingEdit()) return false;
        const idx = Number(lineIdx);
        if (!Number.isInteger(idx) || idx < 0) return false;
        const st = this._studio;
        this.closeChordDiagramPopover();
        st.inlineMenuLineIdx = idx;

        const menu = document.getElementById('wsLineTimingMenu');
        if (!menu) return true;

        const existing = (st.syncTimings || []).find((t) => t.lineIdx === idx);
        const hasTime = Boolean(existing && Number.isFinite(Number(existing.time)));
        const tsLabel = hasTime ? this.fmtTimePrecise(existing.time) : 'Not synced';
        const snippet = this.getLineSnippet(idx);

        menu.innerHTML = `
            <div class="ws-ltm-head">
                <span class="ws-ltm-snippet" title="${this.esc(snippet)}">${this.esc(snippet)}</span>
                <span class="ws-ltm-ts${hasTime ? '' : ' is-unsynced'}">${this.esc(tsLabel)}</span>
            </div>
            <div class="ws-ltm-actions">
                <button type="button" class="ws-ltm-btn ws-ltm-btn-primary" data-action="open-inline-timing-nudge" data-line-idx="${idx}">
                    ${this.renderIcon('sliders')}<span>Edit Timing</span>
                </button>
                <button type="button" class="ws-ltm-btn" data-action="inline-menu-stamp-now" data-line-idx="${idx}">
                    ${this.renderIcon('clock')}<span>Stamp Now</span>
                </button>
                ${hasTime ? `<button type="button" class="ws-ltm-btn ws-ltm-btn-danger" data-action="inline-menu-clear" data-line-idx="${idx}">${this.renderIcon('trash')}<span>Clear</span></button>` : ''}
            </div>
        `;
        menu.style.display = 'block';

        const opts = posOpts || {};
        const vw = (typeof window !== 'undefined' && Number(window.innerWidth)) ? Number(window.innerWidth) : 1024;
        const vh = (typeof window !== 'undefined' && Number(window.innerHeight)) ? Number(window.innerHeight) : 768;
        const menuW = Number(menu.offsetWidth) || 248;
        const menuH = Number(menu.offsetHeight) || (hasTime ? 176 : 136);

        let rawX = Number.isFinite(Number(opts.clientX)) ? Number(opts.clientX) : null;
        let rawY = Number.isFinite(Number(opts.clientY)) ? Number(opts.clientY) : null;
        if ((rawX === null || rawY === null) && opts.lineEl && typeof opts.lineEl.getBoundingClientRect === 'function') {
            const rect = opts.lineEl.getBoundingClientRect();
            rawX = rect.left + 20;
            rawY = rect.bottom + 6;
        }
        if (rawX === null) rawX = Math.round((vw - menuW) / 2);
        if (rawY === null) rawY = Math.round((vh - menuH) / 2);

        const clampedLeft = Math.max(8, Math.min(vw - menuW - 8, Math.round(rawX + 6)));
        const clampedTop = Math.max(8, Math.min(vh - menuH - 8, Math.round(rawY + 6)));
        menu.style.left = `${clampedLeft}px`;
        menu.style.top = `${clampedTop}px`;
        return true;
    },

    closeLineTimingMenu: function() {
        this._studio.inlineMenuLineIdx = -1;
        const menu = document.getElementById('wsLineTimingMenu');
        if (menu) menu.style.display = 'none';
    },

    stampLineFromInlineMenu: async function(lineIdx) {
        const idx = Number(lineIdx);
        if (!Number.isInteger(idx) || idx < 0) return false;
        const st = this._studio;
        const engState = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? window.WorshipAudioEngine.getState()
            : { currentTime: 0, duration: 7200 };
        const maxDuration = (Number.isFinite(Number(engState.duration)) && Number(engState.duration) > 0) ? Number(engState.duration) : 7200;
        const curTime = Math.max(0, Math.min(maxDuration, Math.round((Number(engState.currentTime) || 0) * 100) / 100));

        const map = new Map((st.syncTimings || []).map((t) => [t.lineIdx, t.time]));
        map.set(idx, curTime);
        st.syncTimings = Array.from(map.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([lIdx, time]) => ({ lineIdx: lIdx, time }));

        this.closeLineTimingMenu();
        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        this.syncActiveLineToTime(curTime);
        if (st.inlineNudgeLineIdx >= 0) {
            st.inlineNudgeOriginalTimings = st.syncTimings.map((t) => ({ lineIdx: t.lineIdx, time: t.time }));
            st.inlineNudgeDirty = false;
            this.renderInlineTimingNudgeDock();
        }
        return this.saveSongSyncSettings({ saveTimings: true });
    },

    clearLineFromInlineMenu: async function(lineIdx) {
        const idx = Number(lineIdx);
        if (!Number.isInteger(idx) || idx < 0) return false;
        const st = this._studio;
        st.syncTimings = (st.syncTimings || []).filter((t) => t.lineIdx !== idx);
        this.closeLineTimingMenu();
        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        const curTime = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? (Number(window.WorshipAudioEngine.getState().currentTime) || 0)
            : 0;
        if (st.syncTimings.length === 0) {
            st.activeSyncLineIdx = -1;
            this.applyActiveSyncLineVisual(-1, { skipScroll: true });
        } else {
            this.syncActiveLineToTime(curTime);
        }
        if (st.inlineNudgeLineIdx >= 0) {
            st.inlineNudgeOriginalTimings = st.syncTimings.map((t) => ({ lineIdx: t.lineIdx, time: t.time }));
            st.inlineNudgeDirty = false;
            this.renderInlineTimingNudgeDock();
        }
        return this.saveSongSyncSettings({ saveTimings: true });
    },

    openInlineTimingNudgeDock: function(lineIdx) {
        if (!this.canOpenInlineTimingEdit()) return false;
        const idx = Number(lineIdx);
        if (!Number.isInteger(idx) || idx < 0) return false;
        const st = this._studio;
        this.closeLineTimingMenu();
        this.closeChordDiagramPopover();

        st.inlineNudgeLineIdx = idx;
        st.inlineNudgeOriginalTimings = (st.syncTimings || []).map((t) => ({
            lineIdx: Number(t.lineIdx),
            time: Number(t.time)
        }));
        st.inlineNudgeDirty = false;
        st.inlineNudgeShiftBelow = false;

        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) {
            if (sheet.classList) sheet.classList.add('has-inline-nudge-dock');
            if (typeof sheet.querySelectorAll === 'function') {
                sheet.querySelectorAll('.ws-chord-line.ws-line-editing').forEach((el) => el.classList.remove('ws-line-editing'));
            }
            if (typeof sheet.querySelector === 'function') {
                const targetEl = sheet.querySelector(`.ws-chord-line[data-line-idx="${idx}"]`);
                if (targetEl) {
                    if (targetEl.classList) targetEl.classList.add('ws-line-editing');
                    const viewH = Number(sheet.clientHeight) || 400;
                    const curScroll = Number(sheet.scrollTop) || 0;
                    const lineTop = Number(targetEl.offsetTop) || 0;
                    const safeBottom = curScroll + Math.max(120, viewH - 210);
                    if (lineTop < curScroll + 24 || lineTop > safeBottom) {
                        const targetTop = Math.max(0, lineTop - Math.round(viewH * 0.28));
                        if (typeof sheet.scrollTo === 'function') {
                            sheet.scrollTo({ top: targetTop, behavior: 'smooth' });
                        } else {
                            sheet.scrollTop = targetTop;
                        }
                    }
                }
            }
        }

        const dock = document.getElementById('wsLineTimingNudgeDock');
        if (dock) dock.style.display = 'block';
        this.renderInlineTimingNudgeDock();
        return true;
    },

    closeInlineTimingNudgeDock: function() {
        const st = this._studio;
        st.inlineNudgeLineIdx = -1;
        st.inlineNudgeOriginalTimings = null;
        st.inlineNudgeDirty = false;
        st.inlineNudgeShiftBelow = false;

        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) {
            if (sheet.classList) sheet.classList.remove('has-inline-nudge-dock');
            if (typeof sheet.querySelectorAll === 'function') {
                sheet.querySelectorAll('.ws-chord-line.ws-line-editing').forEach((el) => el.classList.remove('ws-line-editing'));
            }
        }
        const dock = document.getElementById('wsLineTimingNudgeDock');
        if (dock) dock.style.display = 'none';
    },

    renderInlineTimingNudgeDock: function() {
        const st = this._studio;
        const idx = st.inlineNudgeLineIdx;
        if (idx < 0) return;

        const existing = (st.syncTimings || []).find((t) => t.lineIdx === idx);
        const hasTime = Boolean(existing && Number.isFinite(Number(existing.time)));
        const readoutText = hasTime ? this.fmtTimePrecise(existing.time) : 'Not synced';
        const previewText = this.getLineSnippet(idx);

        const previewEl = document.getElementById('wsNudgeLinePreview');
        if (previewEl) {
            previewEl.innerText = previewText;
            previewEl.title = previewText;
        }
        const readoutEl = document.getElementById('wsNudgeTimeReadout');
        if (readoutEl) readoutEl.innerText = readoutText;

        const rippleEl = document.getElementById('wsNudgeRippleToggle');
        if (rippleEl) rippleEl.checked = Boolean(st.inlineNudgeShiftBelow);

        const undoBtn = document.getElementById('wsNudgeUndoBtn');
        if (undoBtn) undoBtn.disabled = !st.inlineNudgeDirty;
    },

    refreshSheetLineTimingPills: function() {
        const sheet = document.getElementById('wsStudioChordSheet');
        if (!sheet) return;
        const st = this._studio;
        const syncMap = new Map((st.syncTimings || []).map((t) => [t.lineIdx, t.time]));
        const nodes = (typeof sheet.querySelectorAll === 'function')
            ? Array.from(sheet.querySelectorAll('.ws-chord-line[data-line-idx]'))
            : [];

        if (nodes.length === 0) {
            const prevScroll = Number(sheet.scrollTop) || 0;
            this.renderChordProSheet();
            sheet.scrollTop = prevScroll;
            return;
        }

        let updatedInPlace = false;
        for (const el of nodes) {
            const idx = (el.dataset && el.dataset.lineIdx != null) ? Number(el.dataset.lineIdx) : Number(el.lineIdx);
            if (!Number.isInteger(idx)) continue;
            updatedInPlace = true;
            const hasTime = syncMap.has(idx);
            const timeVal = hasTime ? syncMap.get(idx) : null;
            if (el.classList) {
                el.classList.toggle('is-synced', hasTime);
                el.classList.toggle('ws-line-editing', st.inlineNudgeLineIdx === idx);
            }
            if (el.dataset) {
                if (hasTime) el.dataset.syncTime = String(timeVal);
                else delete el.dataset.syncTime;
            }
            if (typeof el.querySelector === 'function') {
                let pill = el.querySelector('.ws-line-ts');
                if (hasTime) {
                    const label = this.fmtLinePillTime(timeVal);
                    if (pill) {
                        pill.textContent = label;
                    } else if (typeof document !== 'undefined' && typeof document.createElement === 'function' && typeof el.insertBefore === 'function') {
                        pill = document.createElement('span');
                        pill.className = 'ws-line-ts';
                        pill.textContent = label;
                        el.insertBefore(pill, el.firstChild || null);
                    }
                } else if (pill && typeof pill.remove === 'function') {
                    pill.remove();
                }
            }
        }
        if (!updatedInPlace) {
            const prevScroll = Number(sheet.scrollTop) || 0;
            this.renderChordProSheet();
            sheet.scrollTop = prevScroll;
        }
    },

    nudgeLineTiming: function(lineIdx, deltaSec, opts) {
        const idx = Number(lineIdx);
        const delta = Number(deltaSec);
        if (!Number.isInteger(idx) || idx < 0 || !Number.isFinite(delta)) return null;

        const st = this._studio;
        const o = opts || {};
        const shiftBelow = (typeof o.shiftBelow === 'boolean') ? o.shiftBelow : Boolean(st.inlineNudgeShiftBelow);
        const engState = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? window.WorshipAudioEngine.getState()
            : { currentTime: 0, duration: 7200 };
        const maxDuration = (Number.isFinite(Number(engState.duration)) && Number(engState.duration) > 0)
            ? Number(engState.duration)
            : 7200;
        const clampTime = (val) => Math.max(0, Math.min(maxDuration, Math.round(val * 100) / 100));

        const existingList = Array.isArray(st.syncTimings) ? st.syncTimings : [];
        const map = new Map(existingList.map((t) => [Number(t.lineIdx), Number(t.time)]));
        const baseTime = map.has(idx)
            ? map.get(idx)
            : (Number.isFinite(Number(engState.currentTime)) ? Number(engState.currentTime) : 0);
        const newTargetTime = clampTime(baseTime + delta);

        const nextMap = new Map();
        for (const [entryIdx, entryTime] of map.entries()) {
            if (entryIdx === idx) continue;
            if (shiftBelow && entryIdx > idx) {
                nextMap.set(entryIdx, clampTime(entryTime + delta));
            } else {
                nextMap.set(entryIdx, entryTime);
            }
        }
        nextMap.set(idx, newTargetTime);

        st.syncTimings = Array.from(nextMap.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([lIdx, time]) => ({ lineIdx: lIdx, time }));

        if (st.inlineNudgeLineIdx >= 0) {
            st.inlineNudgeDirty = true;
        }

        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        this.renderInlineTimingNudgeDock();
        this.syncActiveLineToTime(Number(engState.currentTime) || 0);

        return {
            lineIdx: idx,
            time: newTargetTime,
            shiftBelow,
            syncTimings: st.syncTimings
        };
    },

    stampInlineTimingNudgeNow: function() {
        const st = this._studio;
        const idx = st.inlineNudgeLineIdx;
        if (!Number.isInteger(idx) || idx < 0) return false;
        const engState = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? window.WorshipAudioEngine.getState()
            : { currentTime: 0, duration: 7200 };
        const maxDuration = (Number.isFinite(Number(engState.duration)) && Number(engState.duration) > 0)
            ? Number(engState.duration)
            : 7200;
        const curTime = Math.max(0, Math.min(maxDuration, Math.round((Number(engState.currentTime) || 0) * 100) / 100));

        const map = new Map((st.syncTimings || []).map((t) => [t.lineIdx, t.time]));
        map.set(idx, curTime);
        st.syncTimings = Array.from(map.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([lIdx, time]) => ({ lineIdx: lIdx, time }));
        st.inlineNudgeDirty = true;

        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        this.renderInlineTimingNudgeDock();
        this.syncActiveLineToTime(curTime);
        return true;
    },

    undoInlineTimingNudge: function() {
        const st = this._studio;
        if (!Array.isArray(st.inlineNudgeOriginalTimings)) return false;
        st.syncTimings = st.inlineNudgeOriginalTimings.map((t) => ({
            lineIdx: Number(t.lineIdx),
            time: Number(t.time)
        }));
        st.inlineNudgeDirty = false;

        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        this.renderInlineTimingNudgeDock();
        const curTime = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? (Number(window.WorshipAudioEngine.getState().currentTime) || 0)
            : 0;
        if (st.syncTimings.length === 0) {
            st.activeSyncLineIdx = -1;
            this.applyActiveSyncLineVisual(-1, { skipScroll: true });
        } else {
            this.syncActiveLineToTime(curTime);
        }
        return true;
    },

    testInlineTimingNudge: function(lineIdxOverride) {
        const st = this._studio;
        const idx = Number.isInteger(lineIdxOverride) ? lineIdxOverride : st.inlineNudgeLineIdx;
        if (!Number.isInteger(idx) || idx < 0) return 0;
        const existing = (st.syncTimings || []).find((t) => t.lineIdx === idx);
        const targetTime = existing ? Number(existing.time) : 0;
        const auditionSec = Math.max(0, Math.round((targetTime - 2.0) * 100) / 100);
        if (typeof window !== 'undefined' && window.WorshipAudioEngine) {
            if (typeof window.WorshipAudioEngine.seek === 'function') {
                window.WorshipAudioEngine.seek(auditionSec);
            }
            const engState = typeof window.WorshipAudioEngine.getState === 'function'
                ? window.WorshipAudioEngine.getState()
                : { isPlaying: false };
            if (!engState.isPlaying && typeof window.WorshipAudioEngine.play === 'function') {
                window.WorshipAudioEngine.play();
            }
        }
        this.syncActiveLineToTime(auditionSec);
        return auditionSec;
    },

    saveInlineTimingNudge: async function() {
        const st = this._studio;
        if (!st.song) return false;
        const ok = await this.saveSongSyncSettings({ saveTimings: true });
        if (!ok) return false;
        st.inlineNudgeOriginalTimings = (st.syncTimings || []).map((t) => ({
            lineIdx: Number(t.lineIdx),
            time: Number(t.time)
        }));
        st.inlineNudgeDirty = false;
        this.refreshSheetLineTimingPills();
        this.renderTimestampEditor();
        const curTime = (typeof window !== 'undefined' && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getState === 'function')
            ? (Number(window.WorshipAudioEngine.getState().currentTime) || 0)
            : 0;
        this.syncActiveLineToTime(curTime);
        this.closeInlineTimingNudgeDock();
        return true;
    },

    stepSyncOffset: function(delta) {
        const next = Math.round(Math.max(-2.0, Math.min(2.0, (this._studio.syncOffset || 0) + delta)) * 10) / 10;
        this.setSyncOffset(next);
    },

    setSyncOffset: function(val) {
        const next = Math.round(Math.max(-5.0, Math.min(5.0, Number(val) || 0)) * 10) / 10;
        this._studio.syncOffset = next;
        this.renderTimestampEditor();
        this.scheduleAutoSaveScrollOrOffset();
    },

    stepScrollSpeed: function(delta) {
        const next = Math.round(Math.max(0.3, Math.min(3.0, (this._studio.scrollSpeed || 1.0) + delta)) * 10) / 10;
        this._studio.scrollSpeed = next;
        this.updateScrollSpeedUi();
        this.renderTimestampEditor();
        this.scheduleAutoSaveScrollOrOffset();
        if (this.isLiveMdHost()) {
            this.maybeBroadcastLiveMirror({
                autoScrollActive: Boolean(this._studio.autoScrollRunning),
                scrollSpeed: next,
                scrollRatio: this.getSheetScrollRatio()
            }, { immediate: true });
        }
    },

    updateScrollSpeedUi: function() {
        const el = document.getElementById('wsScrollSpeedVal');
        if (el) el.innerText = `${(this._studio.scrollSpeed || 1.0).toFixed(1)}x`;
    },

    scheduleAutoSaveScrollOrOffset: function() {
        if (this._scrollSaveTimer) clearTimeout(this._scrollSaveTimer);
        this._scrollSaveTimer = setTimeout(() => {
            this.saveSongSyncSettings({ saveSpeed: true, saveOffset: true, silent: true });
        }, 700);
    },

    snapTimeToBeatGrid: function(sec) {
        const st = this._studio;
        if (!st.beatSnapEnabled || !st.song) return Math.round(sec * 100) / 100;
        const bpm = parseFloat(st.song.bpm);
        if (!Number.isFinite(bpm) || bpm < 40 || bpm > 240) return Math.round(sec * 100) / 100;
        const beatDur = 60 / bpm;
        return Math.max(0, Math.round(Math.round(sec / beatDur) * beatDur * 100) / 100);
    },

    updateRegionField: function(idx, field, val) {
        const reg = (this._studio.regions || [])[idx];
        if (!reg) return;
        if (field === 'name') reg.name = String(val || '').trim().slice(0, 60) || reg.name;
        else if (field === 'start') {
            const p = this.parseTimeString(val);
            if (p !== null) {
                reg.start = this.snapTimeToBeatGrid(p);
                if (reg.end < reg.start) reg.end = reg.start;
            }
        } else if (field === 'end') {
            const p = this.parseTimeString(val);
            if (p !== null) reg.end = Math.max(reg.start, this.snapTimeToBeatGrid(p));
        } else if (field === 'color') {
            if (/^#[0-9a-fA-F]{6}$/.test(String(val))) reg.color = String(val);
        } else if (field === 'mode') {
            reg.mode = String(val || 'continue');
        }
        this.syncRegionsToEngine();
    },

    setRegionBoundToPlayhead: function(idx, field) {
        const reg = (this._studio.regions || [])[idx];
        if (!reg) return;
        const cur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().currentTime || 0) : 0;
        const snapped = this.snapTimeToBeatGrid(cur);
        if (field === 'start') {
            reg.start = snapped;
            if (reg.end < reg.start) reg.end = reg.start + 1;
        } else {
            reg.end = Math.max(reg.start + 0.5, snapped);
        }
        this.syncRegionsToEngine();
    },

    addCustomRegion: function() {
        const st = this._studio;
        const cur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().currentTime || 0) : 0;
        const dur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().duration || 240) : 240;
        const start = this.snapTimeToBeatGrid(cur);
        const end = Math.min(dur, Math.round((start + 16) * 100) / 100);
        const n = st.regions.length + 1;
        st.regions.push({
            id: `reg_${Date.now()}_${n}`,
            name: `Section ${n}`,
            start,
            end,
            color: this._REGION_COLORS[n % this._REGION_COLORS.length],
            mode: 'continue'
        });
        this.syncRegionsToEngine();
    },

    deleteRegionAt: function(idx) {
        this._studio.regions.splice(idx, 1);
        this.syncRegionsToEngine();
    },

    regenerateAutoRegions: function() {
        const st = this._studio;
        const dur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().duration || 240) : 240;
        st.regions = this.deriveDefaultRegions(st.sections, st.syncTimings, dur);
        this.syncRegionsToEngine();
    },

    renderRegionsEditor: function() {
        const box = document.getElementById('wsRegionsEditorContainer');
        if (!box) return;
        const st = this._studio;
        const regions = st.regions || [];
        const bpm = st.song && st.song.bpm ? `${this.esc(st.song.bpm)} BPM` : 'No BPM';
        box.innerHTML = `
            <div class="ws-editor-head">
                <strong>${this.renderIcon('sliders')} Audio Regions (${regions.length})</strong>
                <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">
                    <label style="font-size:0.68rem; color:#CBD5E1; display:inline-flex; align-items:center; gap:3px; cursor:pointer;" title="Snap region boundaries to song BPM beat grid (${bpm})">
                        <input type="checkbox" id="wsBeatSnapToggle"${st.beatSnapEnabled ? ' checked' : ''}> Beat Snap
                    </label>
                    <button type="button" class="ws-ctrl-btn" data-action="reg-autogen">Auto</button>
                    <button type="button" class="ws-ctrl-btn" data-action="reg-add">+ Add</button>
                    <button type="button" class="ws-ctrl-btn active" data-action="reg-save">Save</button>
                </div>
            </div>
            ${regions.length === 0 ? `<div style="color:#94A3B8; font-size:0.74rem;">No regions yet. Tap <strong>Auto</strong> (from section headers) or <strong>+ Add</strong>.</div>` : regions.map((r, idx) => `
                <div class="ws-reg-edit-row" style="--ws-reg-color:${this.esc(r.color)};">
                    <div class="ws-reg-edit-line">
                        <input type="text" class="ws-dark-input" style="flex:1; min-width:85px; font-weight:700;" value="${this.esc(r.name)}" data-action="reg-edit-field" data-region-idx="${idx}" data-field="name">
                        <input type="color" class="ws-dark-input" style="width:28px; height:24px; padding:1px;" value="${this.esc(r.color)}" data-action="reg-edit-field" data-region-idx="${idx}" data-field="color">
                        <select class="ws-ctrl-select" data-action="reg-edit-field" data-region-idx="${idx}" data-field="mode">
                            <option value="continue"${r.mode === 'continue' ? ' selected' : ''}>Continue</option>
                            <option value="repeat_once"${r.mode === 'repeat_once' ? ' selected' : ''}>Repeat 1x</option>
                            <option value="repeat"${r.mode === 'repeat' ? ' selected' : ''}>Repeat Loop</option>
                            <option value="skip"${r.mode === 'skip' ? ' selected' : ''}>Skip</option>
                            <option value="pause"${r.mode === 'pause' ? ' selected' : ''}>Pause</option>
                        </select>
                        <button type="button" class="ws-ctrl-btn danger" data-action="reg-delete" data-region-idx="${idx}" title="Delete region">&times;</button>
                    </div>
                    <div class="ws-reg-edit-line">
                        <span style="color:#94A3B8;">In:</span>
                        <input type="text" class="ws-dark-input ws-ts-input" value="${this.esc(this.fmtTimePrecise(r.start))}" data-action="reg-edit-field" data-region-idx="${idx}" data-field="start">
                        <button type="button" class="ws-ctrl-btn" data-action="reg-set-playhead" data-region-idx="${idx}" data-field="start" title="Set Start to Playhead">Now</button>
                        <span style="color:#94A3B8;">Out:</span>
                        <input type="text" class="ws-dark-input ws-ts-input" value="${this.esc(this.fmtTimePrecise(r.end))}" data-action="reg-edit-field" data-region-idx="${idx}" data-field="end">
                        <button type="button" class="ws-ctrl-btn" data-action="reg-set-playhead" data-region-idx="${idx}" data-field="end" title="Set End to Playhead">Now</button>
                    </div>
                </div>
            `).join('')}
        `;
    },

    renderTimestampEditor: function() {
        const box = document.getElementById('wsTimestampEditorContainer');
        if (!box) return;
        const st = this._studio;
        const syncMap = new Map((st.syncTimings || []).map((t) => [t.lineIdx, t.time]));
        const offsetVal = Number(st.syncOffset) || 0;
        const offsetText = `${offsetVal > 0 ? '+' : ''}${offsetVal.toFixed(1)}s`;
        const speedText = `${(Number(st.scrollSpeed) || 1.0).toFixed(1)}x`;
        const linesMeta = st.syncableLinesMeta || [];

        box.innerHTML = `
            <div class="ws-editor-head">
                <strong>${this.renderIcon('clock')} Timestamps &amp; Scroll</strong>
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                    <button type="button" class="ws-ctrl-btn ${st.syncRecording ? 'active' : ''}" id="wsSyncToggleBtn" data-action="sync-toggle">1-Pass Tap</button>
                    <button type="button" class="ws-ctrl-btn active" data-action="ts-save-all">Save</button>
                </div>
            </div>
            <div class="ws-tools-row" style="margin-bottom:8px;">
                <div class="ws-ctrl-group">
                    <span>Offset:</span>
                    <button type="button" class="ws-ctrl-btn" data-action="sync-offset-step" data-delta="-0.1">-0.1</button>
                    <span style="min-width:40px; text-align:center; color:#FBBF24;">${this.esc(offsetText)}</span>
                    <button type="button" class="ws-ctrl-btn" data-action="sync-offset-step" data-delta="0.1">+0.1</button>
                    <button type="button" class="ws-ctrl-btn" data-action="sync-offset-reset">0</button>
                </div>
                <div class="ws-ctrl-group">
                    <span>Scroll:</span>
                    <button type="button" class="ws-ctrl-btn" data-action="scroll-speed-step" data-delta="-0.1">&minus;</button>
                    <span style="min-width:34px; text-align:center; color:#38BDF8;">${this.esc(speedText)}</span>
                    <button type="button" class="ws-ctrl-btn" data-action="scroll-speed-step" data-delta="0.1">+</button>
                </div>
            </div>
            <div class="ws-ts-list">
                ${linesMeta.length === 0 ? `<div style="color:#94A3B8; font-size:0.74rem;">Add ChordPro lyrics to edit per-line timestamps.</div>` : linesMeta.map((lm) => {
                    const hasT = syncMap.has(lm.lineIdx);
                    const valStr = hasT ? this.fmtTimePrecise(syncMap.get(lm.lineIdx)) : '';
                    return `
                        <div class="ws-ts-row">
                            <span class="ws-ts-lyric" title="${this.esc(lm.text)}">${this.esc(lm.text)}</span>
                            <input type="text" class="ws-dark-input ws-ts-input" placeholder="--:--" value="${this.esc(valStr)}" data-action="ts-edit-input" data-line-idx="${lm.lineIdx}">
                            <button type="button" class="ws-ctrl-btn" data-action="ts-nudge" data-line-idx="${lm.lineIdx}" data-delta="-0.5" title="-0.5s">-0.5</button>
                            <button type="button" class="ws-ctrl-btn" data-action="ts-nudge" data-line-idx="${lm.lineIdx}" data-delta="0.5" title="+0.5s">+0.5</button>
                            <button type="button" class="ws-ctrl-btn active" data-action="ts-stamp-now" data-line-idx="${lm.lineIdx}" title="Bind to current playhead">Now</button>
                            ${hasT ? `<button type="button" class="ws-ctrl-btn danger" data-action="ts-clear-line" data-line-idx="${lm.lineIdx}" title="Clear line timestamp">&times;</button>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    },

    applyActiveSyncLineVisual: function(matchedIdx, opts) {
        const o = opts || {};
        const sheet = this.getSheetScrollEl();
        if (!sheet) return;
        if (typeof sheet.querySelectorAll === 'function') {
            sheet.querySelectorAll('.ws-chord-line.is-active-sync, .ws-chord-line.active-line').forEach((el) => {
                el.classList.remove('is-active-sync');
                el.classList.remove('active-line');
            });
        }
        if (matchedIdx >= 0 && typeof sheet.querySelector === 'function') {
            const activeEl = sheet.querySelector(`.ws-chord-line[data-line-idx="${matchedIdx}"]`);
            if (activeEl) {
                activeEl.classList.add('is-active-sync');
                activeEl.classList.add('active-line');
                if (!o.skipScroll) {
                    const viewH = Number(sheet.clientHeight) || 400;
                    const targetTop = Math.max(0, (Number(activeEl.offsetTop) || 0) - Math.round(viewH * 0.32));
                    if (o.fromRemote) this.markApplyingRemoteScroll();
                    if (typeof sheet.scrollTo === 'function') {
                        sheet.scrollTo({ top: targetTop, behavior: 'smooth' });
                    } else {
                        sheet.scrollTop = targetTop;
                    }
                }
            }
        }
    },

    syncActiveLineToTime: function(currentTime) {
        const st = this._studio;
        if (st.syncRecording || !st.syncTimings || st.syncTimings.length === 0) return -1;
        const effectiveTime = (Number(currentTime) || 0) + (Number(st.syncOffset) || 0);
        const ordered = [...st.syncTimings].sort((a, b) => (a.time !== b.time ? a.time - b.time : a.lineIdx - b.lineIdx));
        let matchedIdx = -1;
        for (let i = 0; i < ordered.length; i++) {
            if (ordered[i].time <= effectiveTime + 0.05) {
                matchedIdx = ordered[i].lineIdx;
            } else {
                break;
            }
        }
        if (matchedIdx === st.activeSyncLineIdx) return matchedIdx;
        st.activeSyncLineIdx = matchedIdx;
        this.applyActiveSyncLineVisual(matchedIdx);
        if (this.isLiveMdHost() && matchedIdx >= 0) {
            const engState = window.WorshipAudioEngine ? window.WorshipAudioEngine.getState() : { isPlaying: false, currentTime: currentTime || 0 };
            const activeReg = (st.activeRegionIdx >= 0 && st.regions[st.activeRegionIdx]) ? st.regions[st.activeRegionIdx] : null;
            this.maybeBroadcastLiveMirror({
                activeLineIdx: matchedIdx,
                activeRegionIdx: st.activeRegionIdx,
                activeRegionName: activeReg ? activeReg.name : '',
                playheadSec: Math.round((Number(currentTime) || 0) * 100) / 100,
                isPlaying: Boolean(engState.isPlaying),
                scrollRatio: this.getSheetScrollRatio(),
                autoScrollActive: Boolean(st.autoScrollRunning),
                scrollSpeed: st.scrollSpeed
            }, { immediate: true });
        }
        return matchedIdx;
    },

    updateSyncedPlaybackLine: function(curTime) {
        return this.syncActiveLineToTime(curTime);
    },

    // ==========================================================================
    // LIVE MD PHONE SYNC (HOST-CLIENT SSE SESSION + CONTINUOUS SCREEN MIRROR)
    // ==========================================================================
    isLiveMdHost: function() {
        return this._liveMode === 'md' || this._live.mode === 'host';
    },

    isFollowerSynced: function() {
        const isFollower = this._liveMode === 'follower' || this._live.mode === 'follower';
        return isFollower && this._live.followerSynced !== false && this._followerSynced !== false;
    },

    getSheetScrollEl: function() {
        return document.getElementById('wsStudioChordSheet')
            || document.getElementById('wsSheetBody')
            || (typeof document.querySelector === 'function' ? document.querySelector('.ws-stage-sheet-wrap') : null)
            || null;
    },

    getSheetScrollRatio: function() {
        const sheet = this.getSheetScrollEl();
        if (!sheet) return 0;
        const maxScroll = Math.max(0, (Number(sheet.scrollHeight) || 0) - (Number(sheet.clientHeight) || 0));
        if (maxScroll <= 0) return 0;
        const ratio = (Number(sheet.scrollTop) || 0) / maxScroll;
        return Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 1000;
    },

    markApplyingRemoteScroll: function() {
        this._applyingRemoteScroll = true;
        if (this._remoteScrollClearTimer) clearTimeout(this._remoteScrollClearTimer);
        this._remoteScrollClearTimer = setTimeout(() => {
            this._applyingRemoteScroll = false;
            this._remoteScrollClearTimer = null;
        }, 260);
        if (this._remoteScrollClearTimer && typeof this._remoteScrollClearTimer.unref === 'function') {
            this._remoteScrollClearTimer.unref();
        }
    },

    applyRemoteScrollRatio: function(rawRatio) {
        const sheet = this.getSheetScrollEl();
        if (!sheet) return false;
        const clamped = Math.max(0, Math.min(1, Number(rawRatio) || 0));
        const maxScroll = Math.max(0, (Number(sheet.scrollHeight) || 0) - (Number(sheet.clientHeight) || 0));
        const targetTop = Math.round(clamped * maxScroll);
        this.markApplyingRemoteScroll();
        this._live.lastAppliedScrollRatio = Math.round(clamped * 1000) / 1000;
        if (typeof sheet.scrollTo === 'function') {
            sheet.scrollTo({ top: targetTop, behavior: 'smooth' });
        } else {
            sheet.scrollTop = targetTop;
        }
        return true;
    },

    maybeBroadcastLiveMirror: function(patch, opts) {
        if (!this.isLiveMdHost() || !this._live.setlistId) return false;
        const o = opts || {};
        const nowMs = Date.now();
        const throttleMs = Number(o.throttleMs) || 350;
        const st = this._studio;
        const engState = window.WorshipAudioEngine
            ? window.WorshipAudioEngine.getState()
            : { isPlaying: false, currentTime: 0 };
        const activeReg = (st.activeRegionIdx >= 0 && st.regions[st.activeRegionIdx]) ? st.regions[st.activeRegionIdx] : null;

        const payload = {
            activeLineIdx: st.activeSyncLineIdx,
            activeRegionIdx: st.activeRegionIdx,
            activeRegionName: activeReg ? activeReg.name : '',
            playheadSec: Math.round((Number(engState.currentTime) || 0) * 100) / 100,
            isPlaying: Boolean(engState.isPlaying),
            scrollRatio: this.getSheetScrollRatio(),
            autoScrollActive: Boolean(st.autoScrollRunning),
            scrollSpeed: Number(st.scrollSpeed) || 1.0,
            ...(patch || {})
        };

        const prev = this._live.lastLiveBroadcast;
        if (!o.immediate) {
            if (nowMs - (this._live.lastBroadcastAt || 0) < throttleMs) return false;
            if (prev) {
                const sameLine = prev.activeLineIdx === payload.activeLineIdx;
                const sameReg = prev.activeRegionIdx === payload.activeRegionIdx;
                const samePlaying = prev.isPlaying === payload.isPlaying;
                const sameAuto = prev.autoScrollActive === payload.autoScrollActive;
                const sameSpeed = Math.abs((prev.scrollSpeed || 1) - (payload.scrollSpeed || 1)) < 0.01;
                const sameScroll = Math.abs((prev.scrollRatio || 0) - (payload.scrollRatio || 0)) < 0.008;
                const samePlayhead = Math.abs((prev.playheadSec || 0) - (payload.playheadSec || 0)) < 0.35;
                if (sameLine && sameReg && samePlaying && sameAuto && sameSpeed && sameScroll && samePlayhead) {
                    return false;
                }
            }
        }

        this._live.lastLiveBroadcast = { ...payload };
        this._live.lastBroadcastAt = nowMs;
        this.broadcastLiveState(payload);
        return true;
    },

    handleSheetScroll: function() {
        if (this._applyingRemoteScroll) return;
        if (!this.isLiveMdHost() || !this._live.setlistId) return;
        const ratio = this.getSheetScrollRatio();
        const prevManual = this._live.lastManualScrollRatio;
        const delta = prevManual < 0 ? 1 : Math.abs(ratio - prevManual);

        if (delta >= 0.008) {
            this._live.lastManualScrollRatio = ratio;
            this.maybeBroadcastLiveMirror({
                scrollRatio: ratio,
                autoScrollActive: Boolean(this._studio.autoScrollRunning),
                scrollSpeed: this._studio.scrollSpeed
            }, { throttleMs: 280 });
        }

        if (this._live.manualScrollSettleTimer) clearTimeout(this._live.manualScrollSettleTimer);
        this._live.manualScrollSettleTimer = setTimeout(() => {
            this._live.manualScrollSettleTimer = null;
            if (!this.isLiveMdHost() || this._applyingRemoteScroll) return;
            const settled = this.getSheetScrollRatio();
            const lastSent = this._live.lastLiveBroadcast ? this._live.lastLiveBroadcast.scrollRatio : -1;
            if (lastSent < 0 || Math.abs(settled - lastSent) >= 0.008) {
                this._live.lastManualScrollRatio = settled;
                this.maybeBroadcastLiveMirror({
                    scrollRatio: settled,
                    autoScrollActive: Boolean(this._studio.autoScrollRunning),
                    scrollSpeed: this._studio.scrollSpeed
                }, { immediate: true });
            }
        }, 320);
        if (this._live.manualScrollSettleTimer && typeof this._live.manualScrollSettleTimer.unref === 'function') {
            this._live.manualScrollSettleTimer.unref();
        }
    },

    startLiveActivePolling: function() {
        this.stopLiveActivePolling();
        if (this._isOffline) return;
        this._live.pollTimer = setInterval(() => {
            const tab = document.getElementById('worshipTab');
            if (tab && tab.classList.contains('active') && !this._isOffline) {
                this.fetchLiveActiveSessions();
            }
        }, 30000);
    },

    stopLiveActivePolling: function() {
        if (this._live.pollTimer) {
            clearInterval(this._live.pollTimer);
            this._live.pollTimer = null;
        }
    },

    fetchLiveActiveSessions: async function() {
        if (this._isOffline) return;
        const resp = await this.api('/api/worship/v2/live/active');
        if (!resp.ok || !resp.data) return;
        this._live.activeSessions = Array.isArray(resp.data.sessions) ? resp.data.sessions : [];
        this.renderLiveMdBanner();
        if (this._loaded) this.renderLineups();
        if (this._openDetailSetlistId > 0) this.renderSetlistDetailModal(this._openDetailSetlistId);
        this.renderStageLiveUi();
    },

    renderLiveMdBanner: function() {
        const banner = document.getElementById('wsLiveMdBanner');
        if (!banner) return;
        const sessions = this._live.activeSessions || [];
        if (sessions.length === 0) {
            banner.style.display = 'none';
            banner.innerHTML = '';
            return;
        }
        const first = sessions[0];
        const mdName = first.mdName || first.hostName || 'MD';
        const isCreator = Boolean(first.isCreator);
        const canStop = Boolean(first.canStop);
        banner.style.display = 'flex';
        banner.innerHTML = `
            <div class="ws-live-banner-info">
                <span class="ws-live-dot"></span>
                <strong>Live MD Active:</strong>
                <span>${this.esc(first.setlistName || 'Worship Setlist')}</span>
                <span>&middot; Host: <strong>${this.esc(mdName)}</strong></span>
                ${first.songTitle ? `<span>&middot; Now: <strong>${this.esc(first.songTitle)}</strong></span>` : ''}
                <span style="opacity:0.85;">(${Number(first.viewerCount) || 0} connected)</span>
            </div>
            <div class="ws-live-banner-actions">
                ${isCreator
                    ? `<button type="button" class="btn btn-sm" style="background:#FFFFFF; color:#065F46; font-weight:800;" data-action="resume-live-md" data-setlist-id="${Number(first.setlistId)}">${this.renderIcon('radio')} Resume as MD</button>`
                    : `<button type="button" class="btn btn-sm" style="background:#FFFFFF; color:#065F46; font-weight:800;" data-action="join-live-md" data-setlist-id="${Number(first.setlistId)}">${this.renderIcon('radio')} Join Live</button>`}
                ${canStop
                    ? `<button type="button" class="btn btn-sm ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(first.setlistId)}" data-override="${isCreator ? '0' : '1'}">${this.renderIcon('stop')} Stop Live MD</button>`
                    : ''}
            </div>
        `;
    },

    getLightweightLiveQueue: function() {
        return (this._studio.queue || []).slice(0, 50).map((q) => ({
            songId: Number(q.songId),
            title: q.title || '',
            overrideKey: q.overrideKey || '',
            slotLabel: q.slotLabel || ''
        }));
    },

    startLiveMdSession: async function(setlistId) {
        if (!this.guardOnlineWrite('Start Live MD')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) {
            return alert('Add at least one song to this setlist before starting Live MD.');
        }
        this.disconnectLiveStream();
        this._live.mode = 'host';
        this._liveMode = 'md';
        this._live.setlistId = setlistId;
        this._live.lastCueSeq = 0;

        const studioOpen = document.getElementById('worshipStudioModal').classList.contains('active');
        if (!studioOpen || this._studio.setlistId !== setlistId) {
            await this.playLineupPlaylist(setlistId, 0);
        }

        const st = this._studio;
        const engState = window.WorshipAudioEngine ? window.WorshipAudioEngine.getState() : { isPlaying: false, currentTime: 0 };
        const resp = await this.api(`/api/worship/v2/live/${setlistId}/state`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                claimHost: true,
                songIndex: st.queueIndex,
                songId: st.song ? st.song.id : null,
                songTitle: st.song ? st.song.title : '',
                overrideKey: st.song ? this.formatKeyName(st.baseKey, st.transpose) : '',
                transpose: st.transpose,
                queue: this.getLightweightLiveQueue(),
                activeRegionIdx: st.activeRegionIdx,
                activeRegionName: (st.regions[st.activeRegionIdx] && st.regions[st.activeRegionIdx].name) || '',
                armedRegionIdx: st.armedRegionIdx,
                armedRegionName: (st.regions[st.armedRegionIdx] && st.regions[st.armedRegionIdx].name) || '',
                activeLineIdx: st.activeSyncLineIdx,
                isPlaying: Boolean(engState.isPlaying),
                playheadSec: engState.currentTime || 0,
                scrollRatio: this.getSheetScrollRatio(),
                autoScrollActive: Boolean(st.autoScrollRunning),
                scrollSpeed: st.scrollSpeed || 1.0,
                sectionIdx: st.activeSectionIdx,
                sectionName: ''
            })
        });
        if (!resp.ok) {
            this._live.mode = 'off';
            this._liveMode = 'off';
            this._live.setlistId = 0;
            this.renderStageLiveUi();
            return alert((resp.data && resp.data.error) || 'Failed to start Live MD session.');
        }
        this.connectLiveStream(setlistId);
        this.renderStageLiveUi();
        this.showLiveCueToast('Live MD Started \u2014 Band devices can now Join Live!');
        this.fetchLiveActiveSessions();
    },

    resumeLiveMdSession: async function(setlistId) {
        if (!this.guardOnlineWrite('Resume Live MD')) return;
        const sl = (this._data.setlists || []).find((s) => Number(s.id) === Number(setlistId));
        if (!sl || !sl.songs || sl.songs.length === 0) {
            return alert('This setlist has no songs loaded yet.');
        }
        const stateResp = await this.api(`/api/worship/v2/live/${setlistId}/state`);
        const initState = (stateResp.ok && stateResp.data) ? stateResp.data : null;
        if (!initState || !initState.active) {
            this.fetchLiveActiveSessions();
            return this.startLiveMdSession(setlistId);
        }
        if (!initState.isCreator && !initState.canTakeover) {
            return alert('Only the Live MD creator can resume as MD.');
        }
        this.disconnectLiveStream();
        this._live.mode = 'host';
        this._liveMode = 'md';
        this._live.setlistId = setlistId;
        this._live.viewerCount = Number(initState.viewerCount) || 0;
        this._live.lastRemoteState = initState;

        const startIdx = Number.isInteger(initState.songIndex)
            ? Math.max(0, Math.min(sl.songs.length - 1, initState.songIndex))
            : 0;
        await this.playLineupPlaylist(setlistId, startIdx);
        this.connectLiveStream(setlistId);
        this.renderStageLiveUi();
        this.showLiveCueToast('Resumed as Live MD Host');
    },

    joinLiveMdSession: async function(setlistId) {
        if (!this.guardOnlineWrite('Join Live MD')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) {
            return alert('This setlist has no songs loaded yet.');
        }
        const stateResp = await this.api(`/api/worship/v2/live/${setlistId}/state`);
        const initState = (stateResp.ok && stateResp.data) ? stateResp.data : null;
        if (initState && initState.active && initState.isCreator) {
            return this.resumeLiveMdSession(setlistId);
        }

        this.disconnectLiveStream();
        this.cancelLineHoldTimer();
        this.closeLineTimingMenu();
        this.closeInlineTimingNudgeDock();
        this._live.mode = 'follower';
        this._liveMode = 'follower';
        this._live.followerSynced = true;
        this._followerSynced = true;
        this._live.lastAppliedScrollRatio = -1;
        this._live.setlistId = setlistId;
        this._live.lastCueSeq = 0;
        this._live.lastRemoteState = initState;

        const startIdx = (initState && initState.active && Number.isInteger(initState.songIndex))
            ? Math.max(0, Math.min(sl.songs.length - 1, initState.songIndex))
            : 0;

        await this.playLineupPlaylist(setlistId, startIdx);
        this.connectLiveStream(setlistId);
        if (initState && initState.active) {
            await this.applyFollowerLiveState(initState, { forceSnap: true });
        }
        this.renderStageLiveUi();
        this.showLiveCueToast('Joined Live MD \u2014 Synced with Musical Director');
    },

    toggleFollowerSync: async function() {
        if (this._live.mode !== 'follower' && this._liveMode !== 'follower') return;
        const nextSynced = !(this._live.followerSynced && this._followerSynced);
        this._live.followerSynced = nextSynced;
        this._followerSynced = nextSynced;
        this.renderStageLiveUi();
        if (nextSynced) {
            if (this._live.lastRemoteState) {
                await this.applyFollowerLiveState(this._live.lastRemoteState, { forceSnap: true });
            }
            this.showLiveCueToast('Re-Synced to Musical Director');
        } else {
            this.stopAutoScroll();
            this._applyingRemoteScroll = false;
            this.showLiveCueToast('Free Browse \u2014 Tap "Free" to Re-Sync to MD');
        }
    },

    connectLiveStream: function(setlistId) {
        this.disconnectLiveStream();
        if (typeof EventSource === 'undefined') return;
        const es = new EventSource(`/api/worship/v2/live/${setlistId}/stream`, { withCredentials: true });
        this._live.eventSource = es;

        es.addEventListener('state', (ev) => {
            let payload = null;
            try { payload = JSON.parse(ev.data); } catch (_) { return; }
            if (!payload) return;
            this._live.viewerCount = Number(payload.viewerCount) || 0;
            this._live.lastRemoteState = payload;

            if (payload.active === false) {
                const stoppedMsg = payload.stoppedBy
                    ? `Live MD session ended by ${payload.stoppedBy}.`
                    : 'Live MD session ended.';
                this.disconnectLiveStream();
                this._live.mode = 'off';
                this._liveMode = 'off';
                this._live.followerSynced = true;
                this._live.setlistId = 0;
                this._live.viewerCount = 0;
                this._live.activeSessions = (this._live.activeSessions || []).filter((s) => Number(s.setlistId) !== Number(setlistId));
                this.renderLiveMdBanner();
                if (this._loaded) this.renderLineups();
                if (this._openDetailSetlistId > 0) this.renderSetlistDetailModal(this._openDetailSetlistId);
                this.renderStageLiveUi();
                this.showLiveCueToast(stoppedMsg);
                return;
            }

            this.renderStageLiveUi();
            if (this._live.mode === 'follower') {
                this.applyFollowerLiveState(payload);
            }
        });
    },

    disconnectLiveStream: function() {
        if (this._live.eventSource) {
            try { this._live.eventSource.close(); } catch (_) {}
            this._live.eventSource = null;
        }
    },

    applyFollowerLiveState: async function(state, opts) {
        if (!state) return;
        const o = opts || {};
        if (!state.active) {
            this.showLiveCueToast('Live MD session ended.');
            this.leaveLiveMdSession();
            return;
        }
        if (!this.isFollowerSynced()) return;

        const st = this._studio;
        // Preserve musician's own view (Chords/1-4-5/Lyrics), personal Capo, fontSize, Dark/Light theme & local Cue mute!
        const preservedView = st.view;
        const preservedCapo = st.capo;
        const preservedFont = st.fontSize;

        // Mirror MD's live Queue ("Now Playing" + "Up Next")
        if (Array.isArray(state.queue) && state.queue.length > 0) {
            st.queue = state.queue.map((q, i) => {
                const match = (this._data.songs || []).find((s) => Number(s.id) === Number(q.songId));
                return {
                    uid: `mdq_${i}_${q.songId}`,
                    songId: Number(q.songId),
                    title: q.title || (match ? match.title : 'Song'),
                    artist: match ? (match.artist || '') : '',
                    overrideKey: q.overrideKey || '',
                    slotLabel: q.slotLabel || '',
                    setlistId: st.setlistId
                };
            });
            st.playlist = st.queue;
            this.renderQueuePanel();
        }

        if (state.songId && (!st.song || Number(st.song.id) !== Number(state.songId))) {
            const nextIdx = st.queue.findIndex((p) => Number(p.songId) === Number(state.songId));
            const targetIdx = nextIdx >= 0 ? nextIdx : 0;
            const item = st.queue[targetIdx] || { songId: state.songId, overrideKey: state.overrideKey || '' };
            await this.openStudioForSong(item.songId, state.overrideKey || item.overrideKey, st.queue, targetIdx, {
                preservePersonal: true,
                preservedView,
                preservedCapo,
                preservedFont
            });
        }

        if (typeof state.transpose === 'number' && state.transpose !== st.transpose) {
            st.transpose = state.transpose;
            this.renderChordProSheet();
        }

        if (state.regionModes && typeof state.regionModes === 'object' && st.regions.length > 0) {
            st.regions.forEach((r) => {
                if (state.regionModes[r.id]) r.mode = state.regionModes[r.id];
            });
        }

        if (Number.isInteger(state.armedRegionIdx)) {
            st.armedRegionIdx = state.armedRegionIdx;
        }

        const hasLineSync = Number.isInteger(state.activeLineIdx) && state.activeLineIdx >= 0;
        const lineChanged = hasLineSync && (o.forceSnap || state.activeLineIdx !== st.activeSyncLineIdx);
        const hasScrollRatio = typeof state.scrollRatio === 'number' && Number.isFinite(state.scrollRatio);
        const scrollRatioChanged = hasScrollRatio && (
            o.forceSnap
            || this._live.lastAppliedScrollRatio < 0
            || Math.abs(state.scrollRatio - this._live.lastAppliedScrollRatio) >= 0.008
        );
        const regionChanged = Number.isInteger(state.activeRegionIdx) && state.activeRegionIdx >= 0 && (o.forceSnap || state.activeRegionIdx !== st.activeRegionIdx);

        if (regionChanged) {
            st.activeRegionIdx = state.activeRegionIdx;
        }

        // Apply exact .active-line highlight and smooth scroll mirror without feedback loops
        const preferScrollRatio = hasScrollRatio && (
            Boolean(state.autoScrollActive)
            || Boolean(o.forceSnap && state.scrollRatio > 0)
            || (!lineChanged && scrollRatioChanged)
        );

        if (lineChanged) {
            st.activeSyncLineIdx = state.activeLineIdx;
            this.applyActiveSyncLineVisual(state.activeLineIdx, {
                fromRemote: true,
                skipScroll: preferScrollRatio
            });
        }

        if (preferScrollRatio) {
            this.applyRemoteScrollRatio(state.scrollRatio);
        } else if (!hasLineSync && regionChanged) {
            this.markApplyingRemoteScroll();
            this.scrollToSectionByNameOrIdx(state.activeRegionIdx, state.activeRegionName);
        } else if (!hasLineSync && !hasScrollRatio && Number.isInteger(state.sectionIdx) && state.sectionIdx >= 0 && state.sectionIdx !== st.activeSectionIdx) {
            this.markApplyingRemoteScroll();
            this.jumpToSection(state.sectionIdx, false);
        }

        this.renderSectionRibbon();

        // Mirror MD playhead readout & Playing / Auto-Scrolling live indicator on follower
        const localEng = window.WorshipAudioEngine ? window.WorshipAudioEngine.getState() : { isPlaying: false, duration: 240 };
        if (!localEng.isPlaying && typeof state.playheadSec === 'number' && Number.isFinite(state.playheadSec)) {
            const curEl = document.getElementById('wsDeckTimeCur');
            const seekEl = document.getElementById('wsDeckSeek');
            const remEl = document.getElementById('wsDeckTimeRem');
            const dur = Number(localEng.duration) > 0 ? Number(localEng.duration) : 240;
            if (curEl) curEl.innerText = this.fmtTime(state.playheadSec);
            if (seekEl) {
                if (dur > 0) seekEl.max = dur;
                seekEl.value = Math.max(0, Math.min(dur, state.playheadSec));
            }
            if (remEl && dur > 0) {
                remEl.innerText = '-' + this.fmtTime(Math.max(0, dur - state.playheadSec));
            }
        }
        const modePill = document.getElementById('wsPlaybarModeBadge');
        if (modePill) {
            if (state.autoScrollActive) {
                modePill.style.display = 'inline-block';
                modePill.innerText = `MD Auto-Scrolling (${(Number(state.scrollSpeed) || 1.0).toFixed(1)}x)`;
            } else if (state.isPlaying) {
                modePill.style.display = 'inline-block';
                modePill.innerText = 'MD Playing';
            }
        }
        const livePill = document.getElementById('wsStageLivePill');
        if (livePill && (this._live.mode === 'follower' || this._liveMode === 'follower')) {
            livePill.style.display = 'inline-flex';
            if (state.autoScrollActive) livePill.innerText = 'LIVE MD · Auto-Scrolling';
            else if (state.isPlaying) livePill.innerText = 'LIVE MD · Playing';
            else livePill.innerText = 'LIVE MD';
        }

        if (state.cueSeq && state.cueSeq > this._live.lastCueSeq && state.cueText) {
            this._live.lastCueSeq = state.cueSeq;
            const isArmed = state.cueText.toUpperCase().startsWith('NEXT:');
            this.showLiveCueToast(isArmed ? state.cueText : `MD Cue: ${state.cueText}`, isArmed);
            if (state.cueVoice) {
                this.speakVoiceCue(state.cueText.replace(/^NEXT:\s*/i, ''), isArmed ? 'arm' : 'cue');
            }
        }
    },

    broadcastLiveState: async function(patch) {
        if (!this.isLiveMdHost() || !this._live.setlistId) return;
        await this.api(`/api/worship/v2/live/${this._live.setlistId}/state`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch)
        });
    },

    broadcastLiveCue: async function(cueText) {
        if (!cueText) return;
        const voiceOn = Boolean(this._live.cueVoiceEnabled);
        await this.broadcastLiveState({ cueText, cueVoice: voiceOn });
        this.showLiveCueToast(`Cue: ${cueText}`);
        if (voiceOn) this.speakVoiceCue(cueText, 'cue');
    },

    stopLiveMdSession: async function(setlistId, isOverride, opts) {
        if (!this.guardOnlineWrite('Stop Live MD')) return false;
        const sid = Number(setlistId) || Number(this._live.setlistId) || Number(this._studio.setlistId);
        if (!sid) return false;
        const skipConfirm = Boolean(opts && opts.skipConfirm);
        const sess = this.getLiveSessionForSetlist(sid);
        if (!skipConfirm) {
            const hostName = (sess && (sess.mdName || sess.hostName)) || 'the Musical Director';
            const msg = isOverride
                ? `Stop ${hostName}'s active Live MD session for all connected devices?`
                : 'Stop this Live MD session for all connected band devices?';
            if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(msg)) {
                return false;
            }
        }
        const resp = await this.api(`/api/worship/v2/live/${sid}/stop`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({})
        });
        if (!resp.ok) {
            alert((resp.data && resp.data.error) || 'You are not authorized to stop this Live MD session.');
            return false;
        }
        if (Number(this._live.setlistId) === sid) {
            this.disconnectLiveStream();
            this._live.mode = 'off';
            this._liveMode = 'off';
            this._live.setlistId = 0;
            this._live.viewerCount = 0;
            this._live.lastRemoteState = null;
        }
        this._live.activeSessions = (this._live.activeSessions || []).filter((s) => Number(s.setlistId) !== sid);
        this.renderLiveMdBanner();
        if (this._loaded) this.renderLineups();
        if (this._openDetailSetlistId > 0) this.renderSetlistDetailModal(this._openDetailSetlistId);
        this.renderStageLiveUi();
        this.showLiveCueToast('Live MD session stopped.');
        this.fetchLiveActiveSessions();
        return true;
    },

    endLiveMdSession: async function() {
        const sid = this._live.setlistId;
        if (!sid) return;
        return this.stopLiveMdSession(sid, false, { skipConfirm: true });
    },

    leaveLiveMdSession: function() {
        this.disconnectLiveStream();
        this._live.mode = 'off';
        this._liveMode = 'off';
        this._live.followerSynced = true;
        this._followerSynced = true;
        this._live.setlistId = 0;
        this._live.viewerCount = 0;
        this._live.lastRemoteState = null;
        this._live.lastAppliedScrollRatio = -1;
        this.renderStageLiveUi();
    },

    showLiveCueToast: function(text, isArmed) {
        const toast = document.getElementById('wsLiveCueToast');
        if (!toast) return;
        toast.innerText = text;
        toast.classList.toggle('is-armed-cue', Boolean(isArmed));
        toast.style.display = 'block';
        if (this._live.cueToastTimer) clearTimeout(this._live.cueToastTimer);
        this._live.cueToastTimer = setTimeout(() => {
            toast.style.display = 'none';
        }, 4200);
    },

    renderStageLiveUi: function() {
        const pill = document.getElementById('wsStageLivePill');
        const syncPill = document.getElementById('wsFollowerSyncPill');
        const panel = document.getElementById('wsStageLiveMdPanel');
        const mode = this._live.mode;
        const setlistId = this._studio.setlistId;
        const regions = this._studio.regions || [];
        const activeSess = setlistId ? this.getLiveSessionForSetlist(setlistId) : null;
        const remoteCanStop = Boolean(
            (this._live.lastRemoteState && this._live.lastRemoteState.canStop)
            || (activeSess && activeSess.canStop)
            || this._data.canOverrideLiveMd
        );

        if (pill) {
            if (mode === 'host') {
                pill.style.display = 'inline-flex';
                pill.innerText = `LIVE MD (${this._live.viewerCount})`;
            } else if (mode === 'follower') {
                pill.style.display = 'inline-flex';
                pill.innerText = 'LIVE MD';
            } else {
                pill.style.display = 'none';
            }
        }
        if (syncPill) {
            if (mode === 'follower') {
                syncPill.style.display = 'inline-flex';
                syncPill.classList.toggle('is-free', !this._live.followerSynced);
                syncPill.innerText = this._live.followerSynced ? 'Synced' : 'Free';
            } else {
                syncPill.style.display = 'none';
            }
        }

        if (!panel) return;
        const cues = ['Repeat Chorus', 'Go to Bridge', 'Soft Pads', 'Build Up', 'A Cappella', 'Ending'];
        const regionsHtml = regions.length > 0 ? `
            <div class="ws-editor-card">
                <div class="ws-editor-head">
                    <strong>Section Arm &amp; Instant Jump</strong>
                </div>
                ${regions.map((r, idx) => `
                    <div class="ws-md-region-row" style="--ws-reg-color:${this.esc(r.color)};">
                        <strong style="color:#F8FAFC;">${this.esc(r.name)}</strong>
                        <div style="display:flex; gap:4px;">
                            <button type="button" class="ws-ctrl-btn ${this._studio.armedRegionIdx === idx ? 'active' : ''}" data-action="arm-region-md" data-region-idx="${idx}">${this._studio.armedRegionIdx === idx ? 'Armed' : 'Arm Next'}</button>
                            <button type="button" class="ws-ctrl-btn" data-action="jump-region-now" data-region-idx="${idx}" title="Jump immediately (rehearsal)">${this.renderIcon('jump')} Jump</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        ` : '';

        if (mode === 'host') {
            panel.innerHTML = `
                <div class="ws-livemd-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <strong style="color:#34D399; font-size:0.82rem;">${this.renderIcon('radio')} MD Broadcasting (${this._live.viewerCount} connected)</strong>
                        <button type="button" class="ws-ctrl-btn ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(this._live.setlistId || setlistId)}" data-override="0">${this.renderIcon('stop')} Stop Live MD</button>
                    </div>
                    <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.74rem; color:#D1FAE5; margin-top:6px; cursor:pointer;">
                        <input type="checkbox" id="wsMdVoiceCueToggle"${this._live.cueVoiceEnabled ? ' checked' : ''}> Speak Voice Cues on band headphones
                    </label>
                    <div class="ws-cue-chips">
                        ${cues.map((c) => `<button type="button" class="ws-cue-chip" data-action="send-live-cue" data-cue="${this.esc(c)}">${this.esc(c)}</button>`).join('')}
                    </div>
                    <form data-action="send-custom-cue" style="display:flex; gap:6px; margin-top:8px;">
                        <input type="text" class="ws-dark-input" style="flex:1;" placeholder="Custom MD cue (e.g. Acoustic only Verse 2)...">
                        <button type="submit" class="ws-ctrl-btn active">Send</button>
                    </form>
                </div>
                ${regionsHtml}
            `;
        } else if (mode === 'follower') {
            const hostLabel = (this._live.lastRemoteState && (this._live.lastRemoteState.mdName || this._live.lastRemoteState.hostName)) || 'MD';
            panel.innerHTML = `
                <div class="ws-livemd-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                        <strong style="color:#34D399; font-size:0.82rem;">${this.renderIcon('radio')} Connected to Live MD (${this.esc(hostLabel)})</strong>
                        <div style="display:flex; gap:5px; flex-wrap:wrap;">
                            <button type="button" class="ws-ctrl-btn danger" data-action="leave-live-md">Leave</button>
                            ${remoteCanStop ? `<button type="button" class="ws-ctrl-btn ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(this._live.setlistId || setlistId)}" data-override="1">${this.renderIcon('stop')} Stop Live MD</button>` : ''}
                        </div>
                    </div>
                    <p style="font-size:0.74rem; color:#CBD5E1; margin:0 0 8px 0;">Your personal View, Capo, Font, Dark Mode, and local Voice Cue mute stay independent.</p>
                    <button type="button" class="ws-ctrl-btn ${this._live.followerSynced ? 'active' : ''}" style="width:100%; justify-content:center;" data-action="toggle-follower-sync">
                        ${this._live.followerSynced ? 'Synced to MD (Tap for Free Browse)' : 'Free Browse \u2014 Tap to Re-Sync to MD'}
                    </button>
                </div>
                ${regionsHtml}
            `;
        } else {
            const activeControls = activeSess ? `
                <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
                    ${activeSess.isCreator
                        ? `<button type="button" class="ws-ctrl-btn active" style="flex:1; justify-content:center;" data-action="resume-live-md" data-setlist-id="${Number(setlistId)}">${this.renderIcon('radio')} Resume as MD</button>`
                        : `<button type="button" class="ws-ctrl-btn active" style="flex:1; justify-content:center;" data-action="join-live-md" data-setlist-id="${Number(setlistId)}">${this.renderIcon('radio')} Join Live</button>`}
                    ${activeSess.canStop
                        ? `<button type="button" class="ws-ctrl-btn ws-btn-stop-md" data-action="stop-live-md" data-setlist-id="${Number(setlistId)}" data-override="${activeSess.isCreator ? '0' : '1'}">${this.renderIcon('stop')} Stop Live MD</button>`
                        : ''}
                </div>
            ` : (setlistId
                ? `<button type="button" class="ws-ctrl-btn active" style="width:100%; justify-content:center;" data-action="start-live-md" data-setlist-id="${Number(setlistId)}">${this.renderIcon('radio')} Start Live MD Session</button>`
                : `<div style="font-size:0.72rem; color:#FBBF24;">Open a Setlist to broadcast a Live MD session.</div>`);

            panel.innerHTML = `
                <div class="ws-livemd-box">
                    <strong style="color:#34D399; font-size:0.82rem; display:block; margin-bottom:5px;">${this.renderIcon('radio')} Live MD Sync &amp; Stage Cues</strong>
                    <p style="font-size:0.74rem; color:#CBD5E1; margin:0 0 8px 0;">Sync song queue, armed sections, transpose, active lyric line, and spoken voice cues across every musician's screen.</p>
                    ${activeControls}
                </div>
                <div class="ws-editor-card">
                    <div class="ws-editor-head"><strong>Local Rehearsal Voice Cues</strong></div>
                    <div class="ws-cue-chips">
                        ${cues.map((c) => `<button type="button" class="ws-cue-chip" data-action="send-live-cue" data-cue="${this.esc(c)}">${this.esc(c)}</button>`).join('')}
                    </div>
                </div>
                ${regionsHtml}
            `;
        }
    },

    // ==========================================================================
    // FOG STAGE PLAYER (95% FULLSCREEN FOCUS + WAKE LOCK + AUDIO DECK)
    // ==========================================================================
    requestWakeLock: async function() {
        try {
            if (navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
                this._studio.wakeLock = await navigator.wakeLock.request('screen');
            }
        } catch (_) {}
    },

    releaseWakeLock: async function() {
        try {
            if (this._studio.wakeLock && typeof this._studio.wakeLock.release === 'function') {
                await this._studio.wakeLock.release();
            }
        } catch (_) {}
        this._studio.wakeLock = null;
    },

    applyDarkStageTheme: function() {
        const shell = document.getElementById('wsStageShell');
        const btn = document.getElementById('wsStageDarkToggle');
        if (shell) shell.classList.toggle('ws-dark-stage', Boolean(this._studio.darkStage));
        if (btn) btn.innerHTML = this._studio.darkStage ? this.renderIcon('sun') : this.renderIcon('moon');
    },

    toggleDarkStageMode: function() {
        this._studio.darkStage = !this._studio.darkStage;
        try { localStorage.setItem(this.DARK_STAGE_KEY, this._studio.darkStage ? '1' : '0'); } catch (_) {}
        this.applyDarkStageTheme();
    },

    toggleSafetyMenu: function() {
        const menu = document.getElementById('wsSafetyLockMenu');
        if (!menu) return;
        menu.style.display = (menu.style.display === 'none' || !menu.style.display) ? 'block' : 'none';
    },

    toggleSafetyLock: function(key, checked) {
        if (key === 'doubleStop') this._safetyLocks.doubleStop = Boolean(checked);
        if (key === 'lockScrub') this._safetyLocks.lockScrub = Boolean(checked);
        try {
            localStorage.setItem(this.SAFETY_LOCKS_KEY, JSON.stringify({
                doubleStop: this._safetyLocks.doubleStop,
                lockScrub: this._safetyLocks.lockScrub
            }));
        } catch (_) {}
        this.applySafetyLocksUi();
    },

    applySafetyLocksUi: function() {
        const cbStop = document.getElementById('wsLockDoubleStop');
        const cbScrub = document.getElementById('wsLockScrubPlaying');
        const lockBtn = document.getElementById('wsSafetyLockBtn');
        const seek = document.getElementById('wsDeckSeek');
        if (cbStop) cbStop.checked = Boolean(this._safetyLocks.doubleStop);
        if (cbScrub) cbScrub.checked = Boolean(this._safetyLocks.lockScrub);
        const anyLock = Boolean(this._safetyLocks.doubleStop || this._safetyLocks.lockScrub);
        if (lockBtn) lockBtn.classList.toggle('is-locked', anyLock);
        const playing = window.WorshipAudioEngine ? window.WorshipAudioEngine.getState().isPlaying : false;
        if (seek) {
            const lockedNow = Boolean(this._safetyLocks.lockScrub && playing);
            seek.disabled = lockedNow;
            seek.classList.toggle('is-locked', lockedNow);
        }
    },

    switchSideTab: function(tab) {
        const clean = ['queue', 'md', 'mixer'].includes(tab) ? tab : 'queue';
        this._studio.sideTab = clean;
        const map = { queue: 'Queue', md: 'Md', mixer: 'Mixer' };
        Object.keys(map).forEach((k) => {
            const tabBtn = document.getElementById('wsSideTab' + map[k]);
            const panelEl = document.getElementById('wsSidePanel' + map[k]);
            if (tabBtn) tabBtn.classList.toggle('active', k === clean);
            if (panelEl) {
                panelEl.classList.toggle('active', k === clean);
                panelEl.style.display = (k === clean) ? 'block' : 'none';
            }
        });
        if (clean === 'queue') this.renderQueuePanel();
        if (clean === 'md') this.renderStageLiveUi();
        if (clean === 'mixer') {
            this.renderRegionsEditor();
            this.renderTimestampEditor();
        }
    },

    applySidePanelState: function() {
        const drawer = document.getElementById('wsStageToolsDrawer');
        const backdrop = document.getElementById('wsStageToolsBackdrop');
        const btn = document.getElementById('wsDockToolsBtn');
        const isOpen = Boolean(this._studio.sidePanelOpen);
        const isDesktop = (typeof window !== 'undefined' && window.innerWidth >= 900);
        if (drawer) {
            drawer.classList.toggle('is-collapsed', !isOpen);
            drawer.classList.toggle('is-open', isOpen);
        }
        if (backdrop) backdrop.style.display = (isOpen && !isDesktop) ? 'block' : 'none';
        if (btn) btn.classList.toggle('active', isOpen);
    },

    toggleToolsDrawer: function() {
        this._studio.sidePanelOpen = !this._studio.sidePanelOpen;
        this.applySidePanelState();
        if (this._studio.sidePanelOpen) this.switchSideTab(this._studio.sideTab || 'queue');
    },

    openToolsDrawer: function(tab) {
        this._studio.sidePanelOpen = true;
        this.applySidePanelState();
        this.switchSideTab(tab || this._studio.sideTab || 'queue');
    },

    closeToolsDrawer: function() {
        this._studio.sidePanelOpen = false;
        this.applySidePanelState();
    },

    // ==========================================================================
    // FOG STAGE PLAYER LIVE QUEUE, LOOP SONG & AUTOPLAY
    // ==========================================================================
    renderQueuePanel: function() {
        const box = document.getElementById('wsStageQueuePanel');
        const badge = document.getElementById('wsQueueCountBadge');
        const st = this._studio;
        const queue = st.queue || [];
        if (badge) badge.innerText = String(queue.length);
        if (!box) return;

        const qSearch = (st.queueSearch || '').trim().toLowerCase();
        const songbookMatches = st.queueAdderOpen
            ? (this._data.songs || []).filter((s) => !qSearch || `${s.title} ${s.artist} ${s.song_key || ''}`.toLowerCase().includes(qSearch)).slice(0, 30)
            : [];

        box.innerHTML = `
            <div class="ws-queue-head">
                <strong>Live Queue (${queue.length})</strong>
                <div style="display:flex; gap:4px;">
                    <button type="button" class="ws-ctrl-btn ${st.loopSong ? 'active' : ''}" data-action="toggle-loop-song">${this.renderIcon('loop')} Loop</button>
                    <button type="button" class="ws-ctrl-btn ${st.autoplayNext ? 'active' : ''}" data-action="toggle-autoplay">Autoplay</button>
                    <button type="button" class="ws-ctrl-btn active" data-action="queue-toggle-adder">${this.renderIcon('plus')} Add</button>
                </div>
            </div>
            <div class="ws-queue-list">
                ${queue.length === 0 ? `<div style="color:#94A3B8; font-size:0.75rem; padding:10px 0;">Queue is empty. Tap <strong>+ Add</strong> to queue songs.</div>` : queue.map((item, idx) => {
                    const isCur = idx === st.queueIndex;
                    const tag = isCur ? 'NOW PLAYING' : (idx > st.queueIndex ? 'UP NEXT' : 'PLAYED');
                    return `
                        <div class="ws-queue-item ${isCur ? 'is-current' : ''}" draggable="true" data-queue-idx="${idx}">
                            <div class="ws-queue-info" data-action="queue-select" data-queue-idx="${idx}">
                                <div class="ws-queue-title">${idx + 1}. ${this.esc(item.title || 'Song')}</div>
                                <div class="ws-queue-sub">
                                    <span style="color:${isCur ? '#FBBF24' : '#94A3B8'}; font-weight:800;">${tag}</span>
                                    ${item.overrideKey ? `<span>Key: ${this.esc(item.overrideKey)}</span>` : ''}
                                    ${item.slotLabel ? `<span>[${this.esc(item.slotLabel)}]</span>` : ''}
                                </div>
                            </div>
                            <div class="ws-queue-actions">
                                ${idx > 0 ? `<button type="button" class="ws-ctrl-btn" data-action="queue-move" data-queue-idx="${idx}" data-dir="-1" title="Move up">&uarr;</button>` : ''}
                                ${idx < queue.length - 1 ? `<button type="button" class="ws-ctrl-btn" data-action="queue-move" data-queue-idx="${idx}" data-dir="1" title="Move down">&darr;</button>` : ''}
                                ${queue.length > 1 ? `<button type="button" class="ws-ctrl-btn danger" data-action="queue-remove" data-queue-idx="${idx}" title="Remove from queue">&times;</button>` : ''}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
            ${st.queueAdderOpen ? `
                <div class="ws-queue-adder">
                    <input type="search" id="wsQueueAdderSearch" class="ws-dark-input" style="width:100%;" placeholder="Search Songbook to add to live queue..." value="${this.esc(st.queueSearch || '')}">
                    <div class="ws-queue-adder-list">
                        ${songbookMatches.length === 0 ? `<div style="color:#94A3B8; font-size:0.72rem; padding:6px;">No matching songs.</div>` : songbookMatches.map((s) => `
                            <div class="ws-queue-adder-row">
                                <div style="min-width:0; flex:1;">
                                    <div style="font-weight:700; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.esc(s.title)}</div>
                                    <div style="font-size:0.66rem; color:#94A3B8;">${this.esc(s.song_key || 'N/A')} &middot; ${this.esc(s.artist || 'Unknown')}</div>
                                </div>
                                <div style="display:flex; gap:3px;">
                                    <button type="button" class="ws-ctrl-btn active" data-action="queue-add-next" data-song-id="${Number(s.id)}">Next</button>
                                    <button type="button" class="ws-ctrl-btn" data-action="queue-add-end" data-song-id="${Number(s.id)}">+ End</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        `;
    },

    addSongToQueue: function(songId, playNext) {
        const song = (this._data.songs || []).find((s) => Number(s.id) === Number(songId));
        if (!song) return;
        const st = this._studio;
        const entry = {
            uid: `q_${Date.now()}_${song.id}`,
            songId: song.id,
            title: song.title,
            artist: song.artist || '',
            overrideKey: song.song_key || '',
            slotLabel: '',
            setlistId: st.setlistId
        };
        if (playNext) {
            const insertAt = Math.min(st.queue.length, st.queueIndex + 1);
            st.queue.splice(insertAt, 0, entry);
        } else {
            st.queue.push(entry);
        }
        st.playlist = st.queue;
        this.renderQueuePanel();
        this.showLiveCueToast(playNext ? `Queued Next: ${song.title}` : `Added to Queue: ${song.title}`);
        if (this._live.mode === 'host') {
            this.broadcastLiveState({ queue: this.getLightweightLiveQueue() });
        }
    },

    moveQueueItem: function(idx, dir) {
        const toIdx = idx + dir;
        this.reorderQueueItem(idx, toIdx);
    },

    reorderQueueItem: function(fromIdx, toIdx) {
        const st = this._studio;
        if (fromIdx < 0 || toIdx < 0 || fromIdx >= st.queue.length || toIdx >= st.queue.length || fromIdx === toIdx) return;
        const currentUid = st.queue[st.queueIndex] ? st.queue[st.queueIndex].uid : null;
        const [moved] = st.queue.splice(fromIdx, 1);
        st.queue.splice(toIdx, 0, moved);
        if (currentUid) {
            const newCurIdx = st.queue.findIndex((x) => x.uid === currentUid);
            if (newCurIdx >= 0) st.queueIndex = newCurIdx;
        }
        st.playlist = st.queue;
        st.playlistIndex = st.queueIndex;
        this.renderQueuePanel();
        if (this._live.mode === 'host') {
            this.broadcastLiveState({ queue: this.getLightweightLiveQueue(), songIndex: st.queueIndex });
        }
    },

    removeQueueItem: function(idx) {
        const st = this._studio;
        if (st.queue.length <= 1 || idx < 0 || idx >= st.queue.length) return;
        const removedCurrent = (idx === st.queueIndex);
        st.queue.splice(idx, 1);
        if (idx < st.queueIndex) st.queueIndex--;
        if (st.queueIndex >= st.queue.length) st.queueIndex = st.queue.length - 1;
        st.playlist = st.queue;
        st.playlistIndex = st.queueIndex;
        if (removedCurrent && st.queue[st.queueIndex]) {
            const item = st.queue[st.queueIndex];
            this.openStudioForSong(item.songId, item.overrideKey, st.queue, st.queueIndex, { preservePersonal: true });
        } else {
            this.renderQueuePanel();
        }
        if (this._live.mode === 'host') {
            this.broadcastLiveState({ queue: this.getLightweightLiveQueue(), songIndex: st.queueIndex });
        }
    },

    playQueueIndex: function(idx) {
        const st = this._studio;
        if (!st.queue[idx]) return;
        const item = st.queue[idx];
        this.openStudioForSong(item.songId, item.overrideKey, st.queue, idx, { preservePersonal: true });
    },

    toggleLoopSong: function() {
        this._studio.loopSong = !this._studio.loopSong;
        const btn = document.getElementById('wsDockLoopSongBtn');
        if (btn) btn.classList.toggle('active', this._studio.loopSong);
        this.renderQueuePanel();
    },

    toggleAutoplay: function() {
        this._studio.autoplayNext = !this._studio.autoplayNext;
        const btn = document.getElementById('wsDockAutoplayBtn');
        if (btn) btn.classList.toggle('active', this._studio.autoplayNext);
        this.renderQueuePanel();
    },

    playLineupPlaylist: async function(setlistId, startIndex) {
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) return;
        const queue = sl.songs.map((s, i) => ({
            uid: `sl_${sl.id}_${i}_${s.song_id || s.id}`,
            songId: s.song_id || s.id,
            title: s.title || '',
            artist: s.artist || '',
            overrideKey: s.override_key || '',
            setlistId: sl.id,
            setlistName: sl.name,
            slotLabel: s.slot_label || '',
            setlistNote: s.setlist_notes || ''
        }));
        const idx = Math.max(0, Math.min(queue.length - 1, startIndex || 0));
        const item = queue[idx];
        await this.openStudioForSong(item.songId, item.overrideKey, queue, idx);
    },

    openStudioForSong: async function(songId, overrideKey, playlist, playlistIndex, opts = {}) {
        const song = (this._data.songs || []).find((s) => Number(s.id) === Number(songId));
        if (!song) return alert('Song not found in songbook.');

        this.stopAutoScroll();
        this.closeChordDiagramPopover();
        this.cancelLineHoldTimer();
        this.closeLineTimingMenu();
        this.closeInlineTimingNudgeDock();
        this.resetStopConfirm();
        if (window.WorshipAudioEngine) {
            window.WorshipAudioEngine.stop();
            window.WorshipAudioEngine.stopMetronome();
        }

        const st = this._studio;
        st.song = song;
        this.currentSong = song;
        st.audioLoadError = '';
        st.audioLoadPartialMsg = '';
        if (Array.isArray(playlist) && playlist.length > 0) {
            st.queue = playlist.map((p, i) => ({
                uid: p.uid || `q_${i}_${p.songId}`,
                songId: p.songId,
                title: p.title || ((this._data.songs || []).find((x) => Number(x.id) === Number(p.songId)) || {}).title || 'Song',
                artist: p.artist || '',
                overrideKey: p.overrideKey || '',
                setlistId: p.setlistId || 0,
                setlistName: p.setlistName || '',
                slotLabel: p.slotLabel || '',
                setlistNote: p.setlistNote || ''
            }));
            st.queueIndex = Math.max(0, Math.min(st.queue.length - 1, playlistIndex || 0));
        } else {
            st.queue = [{
                uid: `solo_${song.id}`,
                songId: song.id,
                title: song.title,
                artist: song.artist || '',
                overrideKey: overrideKey || song.song_key || '',
                setlistId: 0,
                slotLabel: '',
                setlistNote: ''
            }];
            st.queueIndex = 0;
        }
        st.playlist = st.queue;
        st.playlistIndex = st.queueIndex;
        st.setlistId = (st.queue[0] && st.queue[0].setlistId) ? Number(st.queue[0].setlistId) : 0;
        st.baseKey = song.song_key || 'C';
        st.transpose = (overrideKey && song.song_key) ? this.semitoneDiff(song.song_key, overrideKey) : 0;
        if (opts.preservePersonal) {
            st.view = opts.preservedView || st.view;
            st.capo = Number.isInteger(opts.preservedCapo) ? opts.preservedCapo : st.capo;
            st.fontSize = opts.preservedFont || st.fontSize;
        } else {
            st.capo = 0;
        }
        st.ytVisible = false;
        st.loopA = 0;
        st.loopB = 0;
        st.loopEnabled = false;
        st.deckSemitones = st.syncPitch ? st.transpose : 0;
        st.activeSectionIdx = -1;
        st.activeRegionIdx = -1;
        st.armedRegionIdx = -1;
        st.activeSyncLineIdx = -1;
        st.syncRecording = false;
        st.syncDraftTimings = [];
        st.syncNextCursor = 0;
        st.syncTimings = this.parseSyncArray(song.sync_timings);
        st.scrollSpeed = (Number.isFinite(Number(song.scroll_speed)) && Number(song.scroll_speed) >= 0.3)
            ? Math.max(0.3, Math.min(3.0, Number(song.scroll_speed)))
            : 1.0;
        st.syncOffset = Number.isFinite(Number(song.sync_offset))
            ? Math.max(-5.0, Math.min(5.0, Number(song.sync_offset)))
            : 0;

        const capoEl = document.getElementById('wsStudioCapo');
        if (capoEl) capoEl.value = String(st.capo);
        const tempoEl = document.getElementById('wsDeckTempo');
        if (tempoEl) tempoEl.value = '1';
        const tempoVal = document.getElementById('wsDeckTempoVal');
        if (tempoVal) tempoVal.innerText = '100%';
        const loopBtn = document.getElementById('wsDeckLoopBtn');
        if (loopBtn) { loopBtn.innerText = 'Off'; loopBtn.classList.remove('active'); }
        const loopInfo = document.getElementById('wsDeckLoopInfo');
        if (loopInfo) loopInfo.innerText = '';
        const metroBtn = document.getElementById('wsMetroBtn');
        if (metroBtn) metroBtn.classList.remove('active');
        const syncBar = document.getElementById('wsTapSyncBar') || document.getElementById('wsSyncRecorderBar');
        if (syncBar) syncBar.style.display = 'none';
        const loopSongBtn = document.getElementById('wsDockLoopSongBtn');
        if (loopSongBtn) loopSongBtn.classList.toggle('active', st.loopSong);
        const autoBtn = document.getElementById('wsDockAutoplayBtn');
        if (autoBtn) autoBtn.classList.toggle('active', st.autoplayNext);

        // Auto-reclaim Live MD host role if the creator re-opens their own active Live MD setlist
        if (st.setlistId > 0 && this._live.mode === 'off') {
            const existingActive = this.getLiveSessionForSetlist(st.setlistId);
            if (existingActive && existingActive.isCreator) {
                this._live.mode = 'host';
                this._liveMode = 'md';
                this._live.setlistId = st.setlistId;
                this._live.viewerCount = Number(existingActive.viewerCount) || 0;
                this.connectLiveStream(st.setlistId);
            }
        }

        const titleEl = document.getElementById('wsStudioTitle');
        if (titleEl) titleEl.innerText = song.title;
        const metaEl = document.getElementById('wsStudioMeta');
        if (metaEl) {
            metaEl.innerHTML = `
                <span class="ws-chip">${this.esc(song.artist || 'Unknown Artist')}</span>
                <span class="ws-chip key">Master: ${this.esc(song.song_key || 'N/A')}</span>
                ${overrideKey ? `<span class="ws-chip override">Setlist Key: ${this.esc(overrideKey)}</span>` : ''}
                ${song.bpm ? `<span class="ws-chip">${this.esc(song.bpm)} BPM &middot; ${this.esc(song.time_signature || '4/4')}</span>` : ''}
                ${st.queue.length > 1 ? `<span class="ws-chip">${st.queueIndex + 1} / ${st.queue.length}</span>` : ''}
            `;
        }

        const pdfBtn = document.getElementById('wsStudioPdfBtn');
        if (pdfBtn) pdfBtn.style.display = song.chord_chart_url ? 'inline-flex' : 'none';

        const arrBox = document.getElementById('wsStudioArrangementBox');
        const plItem = st.queue[st.queueIndex];
        const plNote = plItem ? [plItem.slotLabel ? `[${plItem.slotLabel}]` : '', plItem.setlistNote].filter(Boolean).join(' ') : '';
        const combinedArr = [song.arrangement_notes, plNote].filter(Boolean).join('  |  ');
        if (arrBox) {
            arrBox.style.display = combinedArr ? 'block' : 'none';
            arrBox.innerText = combinedArr ? `Roadmap: ${combinedArr}` : '';
        }

        this.applyDarkStageTheme();
        this.updateScrollSpeedUi();
        this.toggleViewSwitcherExpand(st.view === 'nashville');
        this.setStudioView(st.view);

        const modal = document.getElementById('worshipStudioModal');
        if (modal) modal.classList.add('active');
        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) sheet.scrollTop = 0;

        this.applySidePanelState();
        this.requestWakeLock();
        await this.setupStudioMedia(song);

        // Load saved audio regions or auto-derive from ChordPro section headers + sync_timings
        const engDur = window.WorshipAudioEngine ? (window.WorshipAudioEngine.getState().duration || 240) : 240;
        const savedRegions = this.parseRegionsArray(song.audio_regions);
        st.regions = savedRegions.length > 0
            ? savedRegions
            : this.deriveDefaultRegions(st.sections, st.syncTimings, engDur);
        this.syncRegionsToEngine();

        this.renderQueuePanel();
        this.renderTimestampEditor();
        this.renderStageLiveUi();
        this.applySafetyLocksUi();

        if (opts.autoPlay && window.WorshipAudioEngine) {
            await window.WorshipAudioEngine.play();
            if (st.isSilentTimerMode && !st.autoScrollRunning) this.toggleAutoScroll();
        }

        if (this._live.mode === 'host' && st.setlistId === this._live.setlistId) {
            this.broadcastLiveState({
                songIndex: st.queueIndex,
                songId: song.id,
                songTitle: song.title,
                overrideKey: this.formatKeyName(st.baseKey, st.transpose),
                transpose: st.transpose,
                queue: this.getLightweightLiveQueue(),
                activeRegionIdx: -1,
                activeRegionName: '',
                armedRegionIdx: -1,
                armedRegionName: '',
                sectionIdx: -1,
                sectionName: '',
                playheadSec: 0
            });
        }
    },

    setupStudioMedia: async function(song, opts) {
        const o = opts || {};
        const ytBox = document.getElementById('wsStudioYtContainer');
        const toggleYtBtn = document.getElementById('wsToggleYtBtn');
        const loadMsg = document.getElementById('wsDeckLoadStatus');
        const modePill = document.getElementById('wsPlaybarModeBadge');
        const modeBadge = document.getElementById('wsDeckModeBadge');

        if (ytBox) { ytBox.innerHTML = ''; ytBox.style.display = 'none'; }

        this._studio.audioLoadError = '';
        this._studio.audioLoadPartialMsg = '';

        const trackMap = {};
        if (song.stem_vocals_path) trackMap.vocals = `/api/worship/v2/media/${song.stem_vocals_path}`;
        if (song.stem_drums_path)  trackMap.drums  = `/api/worship/v2/media/${song.stem_drums_path}`;
        if (song.stem_bass_path)   trackMap.bass   = `/api/worship/v2/media/${song.stem_bass_path}`;
        if (song.stem_guitar_path) trackMap.guitar = `/api/worship/v2/media/${song.stem_guitar_path}`;
        if (song.stem_piano_path)  trackMap.piano  = `/api/worship/v2/media/${song.stem_piano_path}`;
        if (song.stem_other_path)  trackMap.other  = `/api/worship/v2/media/${song.stem_other_path}`;
        if (song.stem_click_path)  trackMap.click  = `/api/worship/v2/media/${song.stem_click_path}`;
        if (song.stem_cue_path)    trackMap.cues   = `/api/worship/v2/media/${song.stem_cue_path}`;
        if (song.local_audio_path) trackMap.main   = `/api/worship/v2/media/${song.local_audio_path}`;
        else if (song.audio_url)   trackMap.main   = this.formatMediaUrl(song.audio_url);

        const navOffline = (typeof navigator !== 'undefined' && navigator.onLine === false)
            || (typeof window !== 'undefined' && window.koinoniaAuthStatus === 'offline-readonly');
        const isOfflineEnv = Boolean(this._isOffline || navOffline);
        let activeTrackMap = trackMap;
        let hasOfflineCachedAudio = false;
        if (isOfflineEnv && Object.keys(trackMap).length > 0 && window.WorshipAudioEngine && typeof window.WorshipAudioEngine.getCachedAudioResponse === 'function') {
            const cachedOnly = {};
            const entries = Object.entries(trackMap);
            for (let i = 0; i < entries.length; i++) {
                const [slotKey, slotUrl] = entries[i];
                const hit = await window.WorshipAudioEngine.getCachedAudioResponse(slotUrl);
                if (hit) cachedOnly[slotKey] = slotUrl;
            }
            if (Object.keys(cachedOnly).length > 0) {
                activeTrackMap = cachedOnly;
                hasOfflineCachedAudio = true;
            }
        }
        const hasAudio = Object.keys(activeTrackMap).length > 0 && (!isOfflineEnv || hasOfflineCachedAudio);
        const hasYt = Boolean(this.extractYoutubeId(song.youtube_url)) && !isOfflineEnv;
        this._studio.hasPlayableAudio = hasAudio;
        this._studio.isSilentTimerMode = !hasAudio;
        if (toggleYtBtn) toggleYtBtn.style.display = hasYt ? 'inline-flex' : 'none';

        const renderLoadStatusWithRetry = (text, showRetry) => {
            if (!loadMsg) return;
            if (!text) {
                loadMsg.style.display = 'none';
                loadMsg.innerHTML = '';
                return;
            }
            loadMsg.style.display = 'flex';
            loadMsg.innerHTML = `
                <span>${this.esc(text)}</span>
                ${showRetry ? `<button type="button" class="ws-mixer-btn ws-retry-audio-btn" data-action="retry-audio-load">Retry Audio Load</button>` : ''}
            `;
        };

        const activateSilentFallback = (note, showRetry) => {
            this._studio.hasPlayableAudio = false;
            this._studio.isSilentTimerMode = true;
            this._studio.audioLoadError = showRetry ? (note || 'Audio could not be loaded.') : '';
            const maxSync = (this._studio.syncTimings || []).reduce((acc, t) => Math.max(acc, Number(t.time) || 0), 0);
            const estDur = Math.max(180, Math.ceil(maxSync + 20));
            if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.configureSilentTimer === 'function') {
                window.WorshipAudioEngine.configureSilentTimer(estDur);
            }
            if (modePill) { modePill.style.display = 'inline-block'; modePill.innerText = 'Lyrics Timer'; }
            if (modeBadge) modeBadge.innerText = 'Lyrics Timer + Click & MD Cue Mixer';
            renderLoadStatusWithRetry(note || '', Boolean(showRetry));
            this.renderStemsMixer([]);
        };

        // Always keep the 8-Track Mixer strips visible even while loading
        this.renderStemsMixer([]);

        if (hasAudio && window.WorshipAudioEngine) {
            if (modePill) modePill.style.display = 'none';
            if (loadMsg) {
                loadMsg.style.display = 'block';
                loadMsg.innerText = hasOfflineCachedAudio
                    ? 'Loading Offline Audio from device storage...'
                    : 'Loading 8-track audio for Real-Time Mixer...';
            }
            try {
                const res = await window.WorshipAudioEngine.loadTracks(activeTrackMap, {
                    songId: song.id,
                    forceReload: Boolean(o.forceReload)
                });
                // Ignore superseded load from a previous song switch (prevents false "Load failed")
                if (res && res.stale) return;
                if (!res || !res.ok) throw new Error((res && res.error) || 'Could not decode audio.');

                const fromOffline = Boolean(res.loadedFromOfflineCache || window.WorshipAudioEngine.loadedFromOfflineCache);
                const musicalCount = Array.isArray(res.musicalStems) ? res.musicalStems.length : 0;
                if (res.partial && Array.isArray(res.failedTracks) && res.failedTracks.length > 0) {
                    const skipped = res.failedTracks.map((t) => t.slot).join(', ');
                    this._studio.audioLoadPartialMsg = `Skipped track(s): ${skipped}. Loaded tracks remain playable.`;
                    renderLoadStatusWithRetry(this._studio.audioLoadPartialMsg, true);
                } else {
                    renderLoadStatusWithRetry('', false);
                }

                if (modePill) {
                    if (fromOffline) {
                        modePill.style.display = 'inline-block';
                        modePill.innerText = 'Offline Audio Ready';
                    } else {
                        modePill.style.display = 'none';
                    }
                }
                if (modeBadge) {
                    const offlineSuffix = fromOffline ? ' \u00B7 Offline Audio Ready' : '';
                    if (res.html5Fallback) {
                        modeBadge.innerText = `Real-Time Mixer (Mobile Stream Mode)${offlineSuffix}`;
                    } else if (musicalCount > 0) {
                        modeBadge.innerText = `8-Track Stage Mixer (${musicalCount} Stem${musicalCount === 1 ? '' : 's'} + Click/Cue)${offlineSuffix}`;
                    } else if (res.hasMain) {
                        modeBadge.innerText = `8-Track Mixer (Full Track + Click/Cue)${offlineSuffix}`;
                    } else {
                        modeBadge.innerText = `8-Track Mixer (Click / MD Cue Audio)${offlineSuffix}`;
                    }
                }
                window.WorshipAudioEngine.setSemitones(this._studio.deckSemitones);
                window.WorshipAudioEngine.setTempo(1.0);
                this.updateDeckPitchLabel();
                this.renderStemsMixer(res.stems || []);
            } catch (err) {
                activateSilentFallback(`Audio fallback (${(err && err.message) || 'Load failed'}). Lyrics-Only Timer active.`, true);
            }
        } else {
            activateSilentFallback('', false);
        }
    },

    retryAudioLoad: async function() {
        if (!this._studio.song) return;
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.clearTrackCache === 'function') {
            window.WorshipAudioEngine.clearTrackCache();
        }
        await this.setupStudioMedia(this._studio.song, { forceReload: true });
    },

    renderMixerStrips: function(availableStems) {
        return this.renderStemsMixer(availableStems);
    },

    renderStemsMixer: function(availableStems) {
        const box = document.getElementById('wsStemsMixerContainer');
        if (!box || !window.WorshipAudioEngine) return;

        const engState = window.WorshipAudioEngine.getState() || {};
        const st = engState.stemState || {};
        const loadedList = Array.isArray(availableStems) && availableStems.length > 0
            ? availableStems
            : (Array.isArray(engState.loadedTracks) ? engState.loadedTracks : []);
        const loadedSet = new Set(loadedList);
        const musicalOrder = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];
        const hasMusicalStems = musicalOrder.some((k) => loadedSet.has(k));
        const hasMainTrack = loadedSet.has('main') || Boolean(engState.hasMainTrack);
        const hasClickAudio = loadedSet.has('click') || Boolean(engState.hasClickAudio);
        const hasCueAudio = loadedSet.has('cues') || Boolean(engState.hasCueAudio);
        const anySolo = Boolean(engState.anySolo);
        const metroRunning = Boolean(engState.metroRunning);

        const trackDefs = [
            { slot: 'vocals', num: '1', label: 'Vocals', icon: 'mic',       kind: 'stem',    accent: '#10B981' },
            { slot: 'drums',  num: '2', label: 'Drums',  icon: 'drums',     kind: 'stem',    accent: '#10B981' },
            { slot: 'bass',   num: '3', label: 'Bass',   icon: 'bass',      kind: 'stem',    accent: '#10B981' },
            { slot: 'guitar', num: '4', label: 'Guitar', icon: 'guitar',    kind: 'stem',    accent: '#10B981' },
            { slot: 'piano',  num: '5', label: 'Piano',  icon: 'piano',     kind: 'stem',    accent: '#10B981' },
            { slot: 'other',  num: '6', label: 'Other',  icon: 'sliders',   kind: 'stem',    accent: '#10B981' },
            { slot: 'click',  num: '7', label: 'Click',  icon: 'metronome', kind: 'click',   accent: '#38BDF8' },
            { slot: 'cues',   num: '8', label: 'MD Cue', icon: 'cue',       kind: 'cues',    accent: '#F59E0B' }
        ];

        const renderStrip = (cfg, opts) => {
            const o = opts || {};
            const s = st[cfg.slot] || { volume: 1.0, muted: false, solo: false };
            const volPct = Math.round((Number(s.volume) || 0) * 100);
            const isDisabled = Boolean(o.disabled);
            const isSilenced = !isDisabled && (s.muted || (anySolo && !s.solo));
            const stripCls = [
                'ws-stem-strip',
                cfg.kind === 'click' ? 'is-click' : '',
                cfg.kind === 'cues' ? 'is-cues' : '',
                cfg.kind === 'main' ? 'is-main' : '',
                isDisabled ? 'is-empty' : '',
                isSilenced ? 'is-silenced' : ''
            ].filter(Boolean).join(' ');

            return `
                <div class="${stripCls}" data-mixer-slot="${this.esc(cfg.slot)}">
                    <div class="ws-stem-head">
                        <span class="ws-stem-title-wrap">
                            <span class="ws-stem-num">${this.esc(cfg.num)}</span>
                            ${this.renderIcon(cfg.icon)}
                            <span class="ws-stem-name">${this.esc(cfg.label)}</span>
                            <span class="ws-stem-src-pill ${this.esc(o.pillClass || '')}">${this.esc(o.pillText || '')}</span>
                        </span>
                        <div class="ws-stem-controls">
                            ${o.extraBtnHtml || ''}
                            <button type="button" class="ws-stem-btn ${s.muted ? 'muted' : ''}" id="wsStemMute_${this.esc(cfg.slot)}" data-action="stem-mute" data-slot="${this.esc(cfg.slot)}" ${isDisabled ? 'disabled' : ''} title="Mute ${this.esc(cfg.label)}">M</button>
                            <button type="button" class="ws-stem-btn ${s.solo ? 'solo' : ''}" id="wsStemSolo_${this.esc(cfg.slot)}" data-action="stem-solo" data-slot="${this.esc(cfg.slot)}" ${isDisabled ? 'disabled' : ''} title="Solo ${this.esc(cfg.label)}">S</button>
                        </div>
                    </div>
                    <div class="ws-stem-vol-row">
                        <input type="range" class="ws-stem-slider" id="wsStemSlider_${this.esc(cfg.slot)}" min="0" max="1.25" step="0.05" value="${Number(s.volume)}" style="accent-color:${cfg.accent};" data-action="stem-vol" data-slot="${this.esc(cfg.slot)}" ${isDisabled ? 'disabled' : ''} aria-label="${this.esc(cfg.label)} Volume">
                        <span class="ws-stem-vol-val" id="wsStemVolVal_${this.esc(cfg.slot)}">${volPct}%</span>
                    </div>
                </div>
            `;
        };

        const clickExtraBtn = hasClickAudio
            ? ''
            : `<button type="button" class="ws-stem-quick-btn ${metroRunning ? 'active' : ''}" id="wsMixerMetroBtn" data-action="toggle-metronome" title="Start or stop built-in BPM click">${metroRunning ? 'Stop BPM Click' : 'Start BPM Click'}</button>`;
        const cueExtraBtn = `<button type="button" class="ws-stem-quick-btn" data-action="test-md-cue" title="Audition MD Voice Cue">Test Cue</button>`;

        const stripsHtml = [];
        if (hasMusicalStems) {
            trackDefs.slice(0, 6).forEach((cfg) => {
                const loaded = loadedSet.has(cfg.slot);
                stripsHtml.push(renderStrip(cfg, {
                    disabled: !loaded,
                    pillText: loaded ? 'Stem' : 'No Track',
                    pillClass: loaded ? 'is-stem' : 'is-empty'
                }));
            });
        } else {
            if (hasMainTrack) {
                stripsHtml.push(renderStrip(
                    { slot: 'main', num: 'M', label: 'Full Track (Main)', icon: 'music', kind: 'main', accent: '#10B981' },
                    { disabled: false, pillText: 'Audio', pillClass: 'is-audio' }
                ));
            }
            stripsHtml.push(`
                <div class="ws-mixer-stems-hint">
                    <div class="ws-mixer-stems-hint-chips">
                        <span>1 Vocals</span><span>2 Drums</span><span>3 Bass</span><span>4 Guitar</span><span>5 Piano</span><span>6 Other</span>
                    </div>
                    <button type="button" class="ws-stem-quick-btn is-upload" data-action="edit-studio-song">Upload 6 Stems</button>
                </div>
            `);
        }

        // Track 7: Click (Pitch Bypass)
        stripsHtml.push(renderStrip(trackDefs[6], {
            disabled: false,
            pillText: hasClickAudio ? 'Audio Click' : 'Built-in',
            pillClass: hasClickAudio ? 'is-audio' : 'is-builtin',
            extraBtnHtml: clickExtraBtn
        }));

        // Track 8: MD Cue (Pitch Bypass)
        stripsHtml.push(renderStrip(trackDefs[7], {
            disabled: false,
            pillText: hasCueAudio ? 'Audio Cue' : 'Voice Synth',
            pillClass: hasCueAudio ? 'is-audio' : 'is-builtin',
            extraBtnHtml: cueExtraBtn
        }));

        box.style.display = 'grid';
        const retryBarHtml = (this._studio.audioLoadError || this._studio.audioLoadPartialMsg) ? `
            <div class="ws-mixer-status-bar">
                <span>${this.esc(this._studio.audioLoadError || this._studio.audioLoadPartialMsg)}</span>
                <button type="button" class="ws-mixer-btn ws-retry-audio-btn" data-action="retry-audio-load">Retry Audio Load</button>
            </div>
        ` : '';
        box.innerHTML = `
            <div class="ws-mixer-header">
                <span class="ws-mixer-title">${this.renderIcon('sliders')}<span>8-Track Mixer</span></span>
                <div class="ws-mixer-actions">
                    <button type="button" class="ws-mixer-btn ${anySolo ? 'is-solo-active' : ''}" id="wsMixerClearSoloBtn" data-action="mixer-clear-solo">Clear Solo</button>
                    <button type="button" class="ws-mixer-btn" data-action="mixer-reset">Reset Mix</button>
                </div>
            </div>
            ${retryBarHtml}
            ${stripsHtml.join('')}
        `;
    },

    syncMixerUiState: function() {
        if (!window.WorshipAudioEngine) return;
        const engState = window.WorshipAudioEngine.getState() || {};
        const st = engState.stemState || {};
        const anySolo = Boolean(engState.anySolo);

        const clearSoloBtn = document.getElementById('wsMixerClearSoloBtn');
        if (clearSoloBtn) clearSoloBtn.classList.toggle('is-solo-active', anySolo);

        const slots = ['main', 'vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cues'];
        slots.forEach((slot) => {
            const s = st[slot];
            if (!s) return;
            const mBtn = document.getElementById(`wsStemMute_${slot}`);
            const sBtn = document.getElementById(`wsStemSolo_${slot}`);
            const slider = document.getElementById(`wsStemSlider_${slot}`);
            const valEl = document.getElementById(`wsStemVolVal_${slot}`);
            if (mBtn) mBtn.classList.toggle('muted', Boolean(s.muted));
            if (sBtn) sBtn.classList.toggle('solo', Boolean(s.solo));
            if (slider && Math.abs(Number(slider.value) - Number(s.volume)) > 0.005) {
                slider.value = String(Number(s.volume));
            }
            if (valEl) valEl.innerText = `${Math.round((Number(s.volume) || 0) * 100)}%`;

            const strip = document.querySelector(`[data-mixer-slot="${slot}"]`);
            if (strip && !strip.classList.contains('is-empty')) {
                const isSilenced = Boolean(s.muted) || (anySolo && !s.solo);
                strip.classList.toggle('is-silenced', isSilenced);
            }
        });

        const metroBtn = document.getElementById('wsMixerMetroBtn');
        if (metroBtn) {
            const running = Boolean(engState.metroRunning);
            metroBtn.classList.toggle('active', running);
            metroBtn.innerText = running ? 'Stop BPM Click' : 'Start BPM Click';
        }
    },

    setStemVol: function(slot, val) {
        if (!window.WorshipAudioEngine) return;
        const num = parseFloat(val);
        window.WorshipAudioEngine.setStemVolume(slot, num);
        const valEl = document.getElementById(`wsStemVolVal_${slot}`);
        if (valEl && Number.isFinite(num)) valEl.innerText = `${Math.round(num * 100)}%`;
    },

    toggleStemMute: function(slot) {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.toggleStemMute(slot);
        this.syncMixerUiState();
    },

    toggleStemSolo: function(slot) {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.toggleStemSolo(slot);
        this.syncMixerUiState();
    },

    clearStemsSolo: function() {
        if (!window.WorshipAudioEngine || typeof window.WorshipAudioEngine.clearSolo !== 'function') return;
        window.WorshipAudioEngine.clearSolo();
        this.syncMixerUiState();
    },

    resetStemsMixer: function() {
        if (!window.WorshipAudioEngine || typeof window.WorshipAudioEngine.resetMixer !== 'function') return;
        window.WorshipAudioEngine.resetMixer();
        this.syncMixerUiState();
    },

    testMdCueTrack: function() {
        if (window.WorshipAudioEngine && typeof window.WorshipAudioEngine.isTrackAudible === 'function') {
            if (!window.WorshipAudioEngine.isTrackAudible('cues')) {
                this.showLiveCueToast('MD Cue is muted or silenced by Solo');
                return;
            }
        }
        this.speakVoiceCue('Chorus, 2, 3, 4', 'cue');
        this.showLiveCueToast('Test MD Cue: Chorus, 2, 3, 4');
    },

    bindAudioCallbacks: function() {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.setCallbacks({
            onLoadProgress: (done, total) => {
                const loadMsg = document.getElementById('wsDeckLoadStatus');
                if (!loadMsg || !total) return;
                loadMsg.style.display = 'block';
                const currentNum = Math.min(total, (Number(done) || 0) + 1);
                loadMsg.innerText = done >= total
                    ? `Loaded ${total}/${total} audio tracks for Real-Time Mixer.`
                    : `Loading audio track ${currentNum}/${total}...`;
            },
            onTimeUpdate: (cur, dur) => {
                const seek = document.getElementById('wsDeckSeek');
                const curEl = document.getElementById('wsDeckTimeCur');
                const durEl = document.getElementById('wsDeckTimeDur');
                const remEl = document.getElementById('wsDeckTimeRem');
                if (seek && dur > 0) {
                    seek.max = dur;
                    seek.value = cur;
                }
                if (curEl) curEl.innerText = this.fmtTime(cur);
                if (durEl) durEl.innerText = this.fmtTime(dur);
                if (remEl && dur > 0) {
                    const rem = Math.max(0, dur - cur);
                    remEl.innerText = '-' + this.fmtTime(rem);
                    const isPlayingNow = window.WorshipAudioEngine.getState().isPlaying;
                    remEl.classList.toggle('is-ending-soon', Boolean(isPlayingNow && rem <= 30 && rem > 0));
                }
                if (this._studio.syncRecording) {
                    this.updateTapSyncClock(cur);
                }
                this.syncActiveLineToTime(cur);
                if (this.isLiveMdHost()) {
                    const isPlayingNow = window.WorshipAudioEngine ? Boolean(window.WorshipAudioEngine.getState().isPlaying) : false;
                    if (isPlayingNow || this._studio.autoScrollRunning) {
                        this.maybeBroadcastLiveMirror({
                            playheadSec: Math.round((Number(cur) || 0) * 100) / 100,
                            isPlaying: isPlayingNow
                        }, { throttleMs: 500 });
                    }
                }
            },
            onStateChange: (state) => {
                const dockPlay = document.getElementById('wsDockPlayBtn');
                if (dockPlay) {
                    dockPlay.innerHTML = state.isPlaying
                        ? `${this.renderIcon('pause')}<span class="ws-pb-label" id="wsDockPlayLabel">Pause</span>`
                        : `${this.renderIcon('play')}<span class="ws-pb-label" id="wsDockPlayLabel">Play</span>`;
                }
                const durEl = document.getElementById('wsDeckTimeDur');
                const remEl = document.getElementById('wsDeckTimeRem');
                if (durEl && state.duration > 0) durEl.innerText = this.fmtTime(state.duration);
                if (remEl && state.duration > 0) {
                    const rem = Math.max(0, state.duration - state.currentTime);
                    remEl.innerText = '-' + this.fmtTime(rem);
                    remEl.classList.toggle('is-ending-soon', Boolean(state.isPlaying && rem <= 30 && rem > 0));
                }
                this.applySafetyLocksUi();
                if (this.isLiveMdHost()) {
                    const prevPlaying = this._live.lastLiveBroadcast ? this._live.lastLiveBroadcast.isPlaying : null;
                    const playToggled = prevPlaying !== null && prevPlaying !== Boolean(state.isPlaying);
                    this.maybeBroadcastLiveMirror({
                        isPlaying: Boolean(state.isPlaying),
                        playheadSec: Math.round((state.currentTime || 0) * 100) / 100
                    }, { immediate: playToggled, throttleMs: 400 });
                }
            },
            onRegionChange: (info) => {
                if (!info) return;
                const prevRegionIdx = this._studio.activeRegionIdx;
                this._studio.activeRegionIdx = Number.isInteger(info.activeRegionIdx) ? info.activeRegionIdx : -1;
                this._studio.armedRegionIdx = Number.isInteger(info.armedRegionIdx) ? info.armedRegionIdx : -1;
                this.renderSectionRibbon();
                const hasLineSync = Array.isArray(this._studio.syncTimings) && this._studio.syncTimings.length > 0;
                if (info.activeRegion && !hasLineSync) {
                    this.scrollToSectionByNameOrIdx(this._studio.activeRegionIdx, info.activeRegion.name);
                }
                if (info.reason === 'pause') {
                    this.showLiveCueToast('Paused at section end');
                }
                // Immediately mirror natural region transitions during playback to synced followers
                if (this.isLiveMdHost() && this._studio.activeRegionIdx >= 0 && this._studio.activeRegionIdx !== prevRegionIdx) {
                    this.maybeBroadcastLiveMirror({
                        activeRegionIdx: this._studio.activeRegionIdx,
                        activeRegionName: (info.activeRegion && info.activeRegion.name) || ''
                    }, { immediate: true });
                }
            },
            onRegionTransition: (meta) => {
                if (!meta || !meta.target) return;
                if (meta.reason === 'armed') {
                    this.speakVoiceCue(meta.target.name, 'transition');
                    this.showLiveCueToast(`Now: ${meta.target.name}`);
                    if (this._live.mode === 'host') {
                        this.broadcastLiveState({
                            activeRegionIdx: meta.toIdx,
                            activeRegionName: meta.target.name,
                            armedRegionIdx: -1,
                            armedRegionName: '',
                            playheadSec: meta.target.start
                        });
                    }
                }
            },
            onEnded: async () => {
                this.stopAutoScroll();
                const st = this._studio;
                // Per-song Loop takes priority over Autoplay Next
                if (st.loopSong && window.WorshipAudioEngine) {
                    await window.WorshipAudioEngine.seek(0);
                    await window.WorshipAudioEngine.play();
                    if (st.isSilentTimerMode) this.toggleAutoScroll();
                    return;
                }
                if (st.autoplayNext && st.queue.length > 1 && st.queueIndex < st.queue.length - 1) {
                    const nextIdx = st.queueIndex + 1;
                    const item = st.queue[nextIdx];
                    await this.openStudioForSong(item.songId, item.overrideKey, st.queue, nextIdx, {
                        preservePersonal: true,
                        autoPlay: true
                    });
                }
            }
        });
    },

    fmtTime: function(sec) {
        const s = Math.max(0, Math.floor(sec || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    },

    resetStopConfirm: function() {
        this._safetyLocks.stopConfirmUntil = 0;
        if (this._safetyLocks.stopConfirmTimer) {
            clearTimeout(this._safetyLocks.stopConfirmTimer);
            this._safetyLocks.stopConfirmTimer = null;
        }
        const btn = document.getElementById('wsDockStopBtn');
        const lbl = document.getElementById('wsDockStopLabel');
        if (btn) btn.classList.remove('is-confirm-stop');
        if (lbl) lbl.innerText = 'Stop';
    },

    deckTogglePlay: async function() {
        if (!window.WorshipAudioEngine) return;
        const st = window.WorshipAudioEngine.getState();
        if (st.isPlaying) {
            window.WorshipAudioEngine.pause();
            if (this._studio.isSilentTimerMode) this.stopAutoScroll();
        } else {
            await window.WorshipAudioEngine.play();
            if (this._studio.isSilentTimerMode && !this._studio.autoScrollRunning && (this._studio.syncTimings || []).length === 0) {
                this.toggleAutoScroll();
            }
        }
    },

    deckStop: function() {
        if (!window.WorshipAudioEngine) return;
        const engState = window.WorshipAudioEngine.getState();
        // Double-Tap Stop Protection while playing on stage
        if (engState.isPlaying && this._safetyLocks.doubleStop) {
            const now = Date.now();
            if (now > this._safetyLocks.stopConfirmUntil) {
                this._safetyLocks.stopConfirmUntil = now + 2000;
                const btn = document.getElementById('wsDockStopBtn');
                const lbl = document.getElementById('wsDockStopLabel');
                if (btn) btn.classList.add('is-confirm-stop');
                if (lbl) lbl.innerText = 'Tap Again to Stop';
                if (this._safetyLocks.stopConfirmTimer) clearTimeout(this._safetyLocks.stopConfirmTimer);
                this._safetyLocks.stopConfirmTimer = setTimeout(() => this.resetStopConfirm(), 2000);
                return;
            }
        }
        this.resetStopConfirm();
        this.stopAutoScroll();
        window.WorshipAudioEngine.stop();
    },

    deckSeek: function(val) {
        if (!window.WorshipAudioEngine) return;
        const playing = window.WorshipAudioEngine.getState().isPlaying;
        if (this._safetyLocks.lockScrub && playing) {
            this.showLiveCueToast('Scrub locked while playing');
            return;
        }
        window.WorshipAudioEngine.seek(parseFloat(val));
    },

    updateDeckPitchLabel: function() {
        const el = document.getElementById('wsDeckPitchVal');
        if (!el) return;
        const n = this._studio.deckSemitones;
        el.innerText = `${n > 0 ? '+' : ''}${n} st`;
    },

    shiftDeckSemitones: function(delta) {
        const next = Math.max(-6, Math.min(6, this._studio.deckSemitones + delta));
        this._studio.deckSemitones = next;
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.setSemitones(next);
        this.updateDeckPitchLabel();
    },

    onSyncPitchToggle: function() {
        const cb = document.getElementById('wsSyncAudioPitch');
        this._studio.syncPitch = cb ? cb.checked : true;
        if (this._studio.syncPitch) {
            this._studio.deckSemitones = Math.max(-6, Math.min(6, this._studio.transpose));
            if (window.WorshipAudioEngine) window.WorshipAudioEngine.setSemitones(this._studio.deckSemitones);
            this.updateDeckPitchLabel();
        }
    },

    setDeckTempo: function(val) {
        const t = parseFloat(val) || 1.0;
        const el = document.getElementById('wsDeckTempoVal');
        if (el) el.innerText = `${Math.round(t * 100)}%`;
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.setTempo(t);
    },

    markLoopPoint: function(which) {
        if (!window.WorshipAudioEngine) return;
        const cur = window.WorshipAudioEngine.getState().currentTime;
        if (which === 'a') this._studio.loopA = cur;
        else this._studio.loopB = cur;
        window.WorshipAudioEngine.setLoopPoints(this._studio.loopA, this._studio.loopB, this._studio.loopEnabled);
        const info = document.getElementById('wsDeckLoopInfo');
        if (info) info.innerText = `${this.fmtTime(this._studio.loopA)}-${this.fmtTime(this._studio.loopB)}`;
    },

    toggleDeckLoop: function() {
        if (!window.WorshipAudioEngine) return;
        const st = window.WorshipAudioEngine.getState();
        if (!this._studio.loopEnabled && this._studio.loopB <= this._studio.loopA + 0.5) {
            this._studio.loopB = st.duration;
        }
        this._studio.loopEnabled = !this._studio.loopEnabled;
        window.WorshipAudioEngine.setLoopPoints(this._studio.loopA, this._studio.loopB, this._studio.loopEnabled);
        const btn = document.getElementById('wsDeckLoopBtn');
        if (btn) {
            btn.innerText = this._studio.loopEnabled ? 'On' : 'Off';
            btn.classList.toggle('active', this._studio.loopEnabled);
        }
        const info = document.getElementById('wsDeckLoopInfo');
        if (info) info.innerText = `${this.fmtTime(this._studio.loopA)}-${this.fmtTime(this._studio.loopB)}`;
    },

    transposeStudio: function(delta) {
        this._studio.transpose = ((this._studio.transpose + delta + 18) % 12) - 6;
        if (this._studio.syncPitch && this._studio.hasPlayableAudio) {
            this._studio.deckSemitones = Math.max(-6, Math.min(6, this._studio.transpose));
            if (window.WorshipAudioEngine) window.WorshipAudioEngine.setSemitones(this._studio.deckSemitones);
            this.updateDeckPitchLabel();
        }
        this.renderChordProSheet();
        if (this._live.mode === 'host') {
            this.broadcastLiveState({
                transpose: this._studio.transpose,
                overrideKey: this.formatKeyName(this._studio.baseKey, this._studio.transpose)
            });
        }
    },

    resetStudioTranspose: function() {
        this._studio.transpose = 0;
        this._studio.capo = 0;
        const capoEl = document.getElementById('wsStudioCapo');
        if (capoEl) capoEl.value = '0';
        if (this._studio.syncPitch && this._studio.hasPlayableAudio) {
            this._studio.deckSemitones = 0;
            if (window.WorshipAudioEngine) window.WorshipAudioEngine.setSemitones(0);
            this.updateDeckPitchLabel();
        }
        this.renderChordProSheet();
        if (this._live.mode === 'host') {
            this.broadcastLiveState({ transpose: 0, overrideKey: this._studio.baseKey });
        }
    },

    setStudioCapo: function(val) {
        this._studio.capo = parseInt(val, 10) || 0;
        this.renderChordProSheet();
    },

    toggleViewSwitcherExpand: function(forceState) {
        const next = (typeof forceState === 'boolean') ? forceState : !this._studio.viewExpanded;
        this._studio.viewExpanded = next;
        const wrap = document.getElementById('wsStageViewSwitcher');
        const btn = document.getElementById('wsViewExpandBtn');
        if (wrap) wrap.classList.toggle('is-expanded', next);
        if (btn) btn.setAttribute('aria-expanded', next ? 'true' : 'false');
    },

    setStudioView: function(view) {
        this._studio.view = view;
        if (view === 'nashville') this.toggleViewSwitcherExpand(true);
        const c = document.getElementById('wsViewChordsBtn');
        const n = document.getElementById('wsViewNashvilleBtn');
        const l = document.getElementById('wsViewLyricsBtn');
        if (c) c.classList.toggle('active', view === 'chords');
        if (n) n.classList.toggle('active', view === 'nashville');
        if (l) l.classList.toggle('active', view === 'lyrics');
        this.renderChordProSheet();
    },

    adjustStudioFont: function(delta) {
        this._studio.fontSize = Math.max(12, Math.min(28, this._studio.fontSize + delta));
        this.renderChordProSheet();
    },

    toggleAutoScroll: function() {
        const btn = document.getElementById('wsAutoScrollBtn');
        if (this._studio.autoScrollRunning) {
            this.stopAutoScroll();
            return;
        }
        const sheet = this.getSheetScrollEl();
        if (!sheet) return;
        this._studio.autoScrollRunning = true;
        this._studio.autoScrollLastTs = 0;
        this._studio.autoScrollAccum = 0;
        if (btn) btn.classList.add('active');

        if (this.isLiveMdHost()) {
            this.maybeBroadcastLiveMirror({
                autoScrollActive: true,
                scrollSpeed: this._studio.scrollSpeed,
                scrollRatio: this.getSheetScrollRatio()
            }, { immediate: true });
        }

        const stepScroll = (ts) => {
            if (!this._studio.autoScrollRunning) return;
            if (!this._studio.autoScrollLastTs) this._studio.autoScrollLastTs = ts;
            const dt = Math.min(0.1, (ts - this._studio.autoScrollLastTs) / 1000);
            this._studio.autoScrollLastTs = ts;

            if (Date.now() >= this._studio.autoScrollPausedUntil) {
                // Base 18 px/sec scaled by per-song continuous scrollSpeed (0.3x..3.0x)
                const pxPerSec = 18 * (Number(this._studio.scrollSpeed) || 1.0);
                this._studio.autoScrollAccum += pxPerSec * dt;
                if (this._studio.autoScrollAccum >= 1) {
                    const whole = Math.floor(this._studio.autoScrollAccum);
                    this._studio.autoScrollAccum -= whole;
                    sheet.scrollTop += whole;
                }
                if (this.isLiveMdHost()) {
                    this.maybeBroadcastLiveMirror({
                        autoScrollActive: true,
                        scrollSpeed: this._studio.scrollSpeed,
                        scrollRatio: this.getSheetScrollRatio()
                    }, { throttleMs: 350 });
                }
                if (sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 2) {
                    this.stopAutoScroll();
                    return;
                }
            }
            this._studio.autoScrollRaf = requestAnimationFrame(stepScroll);
        };
        if (typeof requestAnimationFrame === 'function') {
            this._studio.autoScrollRaf = requestAnimationFrame(stepScroll);
        }
    },

    stopAutoScroll: function() {
        const wasRunning = Boolean(this._studio.autoScrollRunning);
        this._studio.autoScrollRunning = false;
        if (this._studio.autoScrollRaf) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._studio.autoScrollRaf);
            this._studio.autoScrollRaf = null;
        }
        const btn = document.getElementById('wsAutoScrollBtn');
        if (btn) btn.classList.remove('active');
        if (wasRunning && this.isLiveMdHost()) {
            this.maybeBroadcastLiveMirror({
                autoScrollActive: false,
                scrollSpeed: this._studio.scrollSpeed,
                scrollRatio: this.getSheetScrollRatio()
            }, { immediate: true });
        }
    },

    toggleStudioMetronome: async function() {
        if (!window.WorshipAudioEngine || !this._studio.song) return;
        const on = await window.WorshipAudioEngine.toggleMetronome(this._studio.song.bpm || 72, this._studio.song.time_signature || '4/4');
        const btn = document.getElementById('wsMetroBtn');
        if (btn) btn.classList.toggle('active', on);
        this.syncMixerUiState();
    },

    extractYoutubeId: function(url) {
        if (!url) return null;
        const m = String(url).match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
        return (m && m[1]) ? m[1] : null;
    },

    renderStudioYoutube: function(url) {
        const ytBox = document.getElementById('wsStudioYtContainer');
        const vidId = this.extractYoutubeId(url);
        if (!vidId) { ytBox.style.display = 'none'; ytBox.innerHTML = ''; return; }
        ytBox.style.display = 'block';
        ytBox.innerHTML = `<div class="ws-yt-embed-wrap"><iframe src="https://www.youtube.com/embed/${vidId}?rel=0" frameborder="0" allow="autoplay; encrypted-media" allowfullscreen></iframe></div>`;
    },

    toggleStudioYoutube: function() {
        if (!this._studio.song || !this._studio.song.youtube_url) return;
        this._studio.ytVisible = !this._studio.ytVisible;
        if (this._studio.ytVisible) this.renderStudioYoutube(this._studio.song.youtube_url);
        else {
            const ytBox = document.getElementById('wsStudioYtContainer');
            ytBox.innerHTML = '';
            ytBox.style.display = 'none';
        }
    },

    openStudioPdf: function() {
        if (this._studio.song && this._studio.song.chord_chart_url) {
            window.open(this.formatMediaUrl(this._studio.song.chord_chart_url), '_blank', 'noopener');
        }
    },

    editCurrentStudioSong: function() {
        if (!this._studio.song) return;
        const id = this._studio.song.id;
        this.closeStudio();
        this.openSongModal(id);
    },

    studioPrevSong: function() {
        const st = this._studio;
        if (st.queue.length < 2) return;
        const nextIdx = (st.queueIndex - 1 + st.queue.length) % st.queue.length;
        const item = st.queue[nextIdx];
        this.openStudioForSong(item.songId, item.overrideKey, st.queue, nextIdx, { preservePersonal: true });
    },

    studioNextSong: function() {
        const st = this._studio;
        if (st.queue.length < 2) return;
        const nextIdx = (st.queueIndex + 1) % st.queue.length;
        const item = st.queue[nextIdx];
        this.openStudioForSong(item.songId, item.overrideKey, st.queue, nextIdx, { preservePersonal: true });
    },

    closeStudio: async function() {
        this.stopAutoScroll();
        this.closeChordDiagramPopover();
        this.cancelLineHoldTimer();
        this.closeLineTimingMenu();
        this.closeInlineTimingNudgeDock();
        this.resetStopConfirm();
        this.releaseWakeLock();
        const menu = document.getElementById('wsSafetyLockMenu');
        if (menu) menu.style.display = 'none';
        if (this._live.mode === 'host' && this._live.setlistId) {
            const shouldStop = (typeof window !== 'undefined' && typeof window.confirm === 'function')
                ? window.confirm('You are currently hosting Live MD.\n\nClick OK to STOP the Live MD session for everyone, or Cancel to keep Live MD running in the background (you can Resume or Stop from the Worship Hub banner).')
                : false;
            if (shouldStop) {
                await this.stopLiveMdSession(this._live.setlistId, false, { skipConfirm: true });
            } else {
                this.disconnectLiveStream();
                this._live.mode = 'off';
                this._liveMode = 'off';
                this.fetchLiveActiveSessions();
            }
        } else if (this._live.mode === 'follower') {
            this.leaveLiveMdSession();
        }
        if (window.WorshipAudioEngine) {
            window.WorshipAudioEngine.stop();
            window.WorshipAudioEngine.stopMetronome();
        }
        const ytBox = document.getElementById('wsStudioYtContainer');
        if (ytBox) { ytBox.innerHTML = ''; ytBox.style.display = 'none'; }
        document.getElementById('worshipStudioModal').classList.remove('active');
    },

    formatMediaUrl: function(url) {
        if (!url) return '';
        const gMatch = String(url).match(/(?:drive|docs)\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([-\w]+)/);
        if (gMatch && gMatch[1]) return `https://docs.google.com/uc?export=download&id=${gMatch[1]}`;
        if (url.includes('dropbox.com')) {
            return url.replace('www.dropbox.com', 'dl.dropboxusercontent.com').replace('?dl=0', '').replace('&dl=0', '') + '?raw=1';
        }
        return url;
    },

    closePlayer: function() {
        const playerDiv = document.getElementById('worshipAudioPlayer');
        const audioElem = document.getElementById('wpAudio');
        const ytContainer = document.getElementById('wpYoutubeContainer');
        if (audioElem) { audioElem.pause(); audioElem.src = ''; }
        if (ytContainer) ytContainer.innerHTML = '';
        if (playerDiv) playerDiv.style.display = 'none';
    }
};

document.addEventListener('DOMContentLoaded', () => {
    V3Worship.init();
});
