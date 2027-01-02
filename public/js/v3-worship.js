// ==============================================================================
// FIRE OF GOD (FOG) — WORSHIP HUB V2.2 (STAGE TRAXX EDITION)
// Features: Community Categories, Search-First Song Picker, Drag & Drop Ordering,
// 95% Fullscreen Stage Focus Player, Wake Lock, 1-Pass Audio-Synced Chords,
// Offline Guitar/Piano Chord SVG Diagrams, Live MD SSE Sync, & Offline Mode.
// Security: 100% delegated DOM events (zero inline dynamic onclick handlers).
// ==============================================================================

window.V3Worship = {
    OFFLINE_CACHE_KEY: 'fog_worship_offline_v2',
    DARK_STAGE_KEY: 'fog_worship_stage_dark',

    _isHooked: false,
    _eventsBound: false,
    _loaded: false,
    _isOffline: false,
    _offlineSavedAt: null,

    _data: {
        songs: [],
        setlists: [],
        teamDirectory: [],
        blockouts: [],
        myBlockouts: [],
        myInvites: [],
        canDelete: false,
        currentYouthId: 0,
        manilaNow: ''
    },

    _lineupFilter: 'upcoming',
    _songFilter: 'all',
    _calYear: new Date().getFullYear(),
    _calMonth: new Date().getMonth(),
    _calSelectedDate: '',

    _live: {
        activeSessions: [],
        pollTimer: null,
        mode: 'off', // 'off' | 'host' | 'follower'
        setlistId: 0,
        eventSource: null,
        viewerCount: 0,
        lastCueSeq: 0,
        cueToastTimer: null
    },

    _drag: {
        setlistId: 0,
        mappingId: 0,
        touchRow: null,
        touchSetlistId: 0
    },

    _studio: {
        song: null,
        setlistId: 0,
        baseKey: 'C',
        transpose: 0,
        capo: 0,
        view: 'chords',
        fontSize: 16,
        darkStage: true,
        dockMinimized: false,
        toolsOpen: false,
        autoScrollTimer: null,
        autoScrollPausedUntil: 0,
        wakeLock: null,
        ytVisible: false,
        playlist: [],
        playlistIndex: 0,
        deckSemitones: 0,
        syncPitch: true,
        loopA: 0,
        loopB: 0,
        loopEnabled: false,
        hasPlayableAudio: false,
        sections: [],
        activeSectionIdx: -1,
        syncTimings: [],
        syncableLineIndices: [],
        activeSyncLineIdx: -1,
        syncRecording: false,
        syncDraftTimings: [],
        syncNextCursor: 0
    },

    _SHARPS: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
    _FLATS:  ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'],
    _FLAT_KEYS: new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']),
    _NASHVILLE: ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'],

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
        } catch (_) {}
        this.hookIntoLifecycle();
        this.bindDomEvents();
        this.bindAudioCallbacks();
        this.updateOfflineStatusPill();
    },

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
            'worshipSetlistModal',
            'worshipAssignModal',
            'worshipAddSongToLineupModal',
            'worshipImportModal',
            'editSongModal',
            'worshipStudioModal',
            'worshipAudioPlayer'
        ];

        const handleScopedClick = (e) => {
            const chordTok = e.target.closest('.ws-chord-token.is-clickable');
            if (chordTok && chordTok.dataset.chord) {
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

            const syncedLine = e.target.closest('.ws-chord-line.is-synced');
            if (syncedLine && !e.target.closest('.ws-chord-token.is-clickable') && !this._studio.syncRecording) {
                const sec = parseFloat(syncedLine.dataset.syncTime);
                if (Number.isFinite(sec) && window.WorshipAudioEngine && this._studio.hasPlayableAudio) {
                    window.WorshipAudioEngine.seek(sec);
                }
                return;
            }

            const actionEl = e.target.closest('[data-action]');
            if (!actionEl) return;
            const action = actionEl.dataset.action;
            this.dispatchAction(action, actionEl, e);
        };

        const handleScopedInput = (e) => {
            const id = e.target.id;
            if (id === 'wsLineupSearch') return this.renderLineups();
            if (id === 'wsSongSearch') return this.renderSongs();
            if (id === 'wsAssignMemberSearch') return this.renderAssignMemberOptions();
            if (id === 'wsPickerSearchInput') return this.renderSongPickerResults();
            if (id === 'wsDeckSeek') return this.deckSeek(e.target.value);
            if (id === 'wsDeckTempo') return this.setDeckTempo(e.target.value);
            if (e.target.dataset && e.target.dataset.action === 'stem-vol') {
                return this.setStemVol(e.target.dataset.slot, e.target.value);
            }
        };

        const handleScopedChange = (e) => {
            const id = e.target.id;
            if (id === 'wsStudioCapo') return this.setStudioCapo(e.target.value);
            if (id === 'wsSyncAudioPitch') return this.onSyncPitchToggle();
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
            el.addEventListener('input', handleScopedInput);
            el.addEventListener('change', handleScopedChange);
            el.addEventListener('submit', handleScopedSubmit);
        });

        // Desktop & Touch Drag-and-Drop Reordering on Setlist Songs
        const setlistsBox = document.getElementById('worshipSetlistsContainer');
        if (setlistsBox) {
            setlistsBox.addEventListener('dragstart', (e) => {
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

            setlistsBox.addEventListener('dragover', (e) => {
                const row = e.target.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!row || Number(row.dataset.setlistId) !== this._drag.setlistId) return;
                e.preventDefault();
                setlistsBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                if (Number(row.dataset.mappingId) !== this._drag.mappingId) {
                    row.classList.add('is-drag-over');
                }
            });

            setlistsBox.addEventListener('drop', (e) => {
                const targetRow = e.target.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!targetRow || Number(targetRow.dataset.setlistId) !== this._drag.setlistId) return;
                e.preventDefault();
                const targetMappingId = Number(targetRow.dataset.mappingId);
                const srcMappingId = this._drag.mappingId;
                const setlistId = this._drag.setlistId;
                setlistsBox.querySelectorAll('.ws-setlist-song-row').forEach((r) => r.classList.remove('is-dragging', 'is-drag-over'));
                if (srcMappingId && targetMappingId && srcMappingId !== targetMappingId) {
                    this.reorderSetlistSongByDrop(setlistId, srcMappingId, targetMappingId);
                }
            });

            setlistsBox.addEventListener('dragend', () => {
                setlistsBox.querySelectorAll('.ws-setlist-song-row').forEach((r) => r.classList.remove('is-dragging', 'is-drag-over'));
                this._drag.setlistId = 0;
                this._drag.mappingId = 0;
            });

            // Mobile Touch Drag Reordering via ⋮⋮ handle
            setlistsBox.addEventListener('touchstart', (e) => {
                const handle = e.target.closest('.ws-drag-handle');
                if (!handle) return;
                const row = handle.closest('.ws-setlist-song-row[data-mapping-id]');
                if (!row) return;
                this._drag.touchRow = row;
                this._drag.touchSetlistId = Number(row.dataset.setlistId);
                row.classList.add('is-dragging');
            }, { passive: true });

            setlistsBox.addEventListener('touchmove', (e) => {
                if (!this._drag.touchRow || !e.touches || !e.touches[0]) return;
                e.preventDefault();
                const t = e.touches[0];
                const under = document.elementFromPoint(t.clientX, t.clientY);
                const targetRow = under ? under.closest('.ws-setlist-song-row[data-mapping-id]') : null;
                setlistsBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                if (targetRow && targetRow !== this._drag.touchRow && Number(targetRow.dataset.setlistId) === this._drag.touchSetlistId) {
                    targetRow.classList.add('is-drag-over');
                }
            }, { passive: false });

            setlistsBox.addEventListener('touchend', () => {
                if (!this._drag.touchRow) return;
                const srcRow = this._drag.touchRow;
                const setlistId = this._drag.touchSetlistId;
                const targetRow = setlistsBox.querySelector('.ws-setlist-song-row.is-drag-over');
                srcRow.classList.remove('is-dragging');
                setlistsBox.querySelectorAll('.ws-setlist-song-row.is-drag-over').forEach((r) => r.classList.remove('is-drag-over'));
                this._drag.touchRow = null;
                this._drag.touchSetlistId = 0;
                if (targetRow && targetRow !== srcRow) {
                    this.reorderSetlistSongByDrop(setlistId, Number(srcRow.dataset.mappingId), Number(targetRow.dataset.mappingId));
                }
            });
        }

        // Manual scroll nudge detection inside Stage Player canvas (so auto-scroll never fights user finger)
        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) {
            const pauseAutoScrollBriefly = () => {
                if (this._studio.autoScrollTimer) {
                    this._studio.autoScrollPausedUntil = Date.now() + 1400;
                }
            };
            sheet.addEventListener('touchstart', pauseAutoScrollBriefly, { passive: true });
            sheet.addEventListener('wheel', pauseAutoScrollBriefly, { passive: true });
            sheet.addEventListener('pointerdown', pauseAutoScrollBriefly, { passive: true });
        }

        // Spacebar shortcut for Tap-to-Sync & Escape to close Stage Player
        document.addEventListener('keydown', (e) => {
            const modal = document.getElementById('worshipStudioModal');
            if (!modal || !modal.classList.contains('active')) return;
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

            if (e.code === 'Space' && this._studio.syncRecording) {
                e.preventDefault();
                this.stampNextSyncLine();
            } else if (e.key === 'Escape') {
                const popover = document.getElementById('wsChordDiagramPopover');
                if (popover && popover.style.display !== 'none') {
                    this.closeChordDiagramPopover();
                } else if (this._studio.toolsOpen) {
                    this.closeToolsDrawer();
                }
            }
        });
    },

    dispatchAction: function(action, el) {
        const d = el.dataset || {};
        switch (action) {
            case 'save-offline': return this.refreshOfflineBackup();
            case 'open-lineup-modal': return this.openLineupModal(d.setlistId ? Number(d.setlistId) : null, d.prefillDate || '');
            case 'close-lineup-modal': return this.closeLineupModal();
            case 'open-song-modal': return this.openSongModal(d.songId ? Number(d.songId) : null, d.attachSetlistId ? Number(d.attachSetlistId) : 0);
            case 'close-song-modal': return this.closeSongModal();
            case 'open-import-modal': return this.openImportModal(d.setlistId ? Number(d.setlistId) : 0);
            case 'close-import-modal': return this.closeImportModal();
            case 'switch-subtab': return this.switchWorshipSubTab(d.tab);
            case 'filter-lineups': return this.setLineupFilter(d.lineupFilter, el);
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
            // Stage Focus Player actions
            case 'studio-view': return this.setStudioView(d.view);
            case 'toggle-stage-dark': return this.toggleDarkStageMode();
            case 'close-studio': return this.closeStudio();
            case 'jump-section': return this.jumpToSection(Number(d.sectionIdx), true);
            case 'close-chord-popover': return this.closeChordDiagramPopover();
            case 'deck-toggle-play': return this.deckTogglePlay();
            case 'deck-stop': return this.deckStop();
            case 'studio-prev': return this.studioPrevSong();
            case 'studio-next': return this.studioNextSong();
            case 'studio-transpose': return this.transposeStudio(Number(d.delta));
            case 'studio-reset-transpose': return this.resetStudioTranspose();
            case 'studio-font': return this.adjustStudioFont(Number(d.delta));
            case 'toggle-autoscroll': return this.toggleAutoScroll();
            case 'toggle-tools-drawer': return this.toggleToolsDrawer();
            case 'close-tools-drawer': return this.closeToolsDrawer();
            case 'toggle-dock-collapse': return this.toggleDockCollapse();
            case 'toggle-metronome': return this.toggleStudioMetronome();
            case 'toggle-youtube': return this.toggleStudioYoutube();
            case 'open-studio-pdf': return this.openStudioPdf();
            case 'edit-studio-song': return this.editCurrentStudioSong();
            case 'deck-pitch': return this.shiftDeckSemitones(Number(d.delta));
            case 'deck-loop-mark': return this.markLoopPoint(d.point);
            case 'deck-loop-toggle': return this.toggleDeckLoop();
            case 'stem-mute': return this.toggleStemMute(d.slot);
            case 'stem-solo': return this.toggleStemSolo(d.slot);
            // Tap-to-Sync actions
            case 'sync-toggle': return this.toggleSyncRecorder();
            case 'sync-stamp-next': return this.stampNextSyncLine();
            case 'sync-save': return this.saveSyncTimings();
            case 'sync-clear': return this.clearSyncTimings();
            // Live MD Phone Sync actions
            case 'start-live-md': return this.startLiveMdSession(Number(d.setlistId));
            case 'join-live-md': return this.joinLiveMdSession(Number(d.setlistId));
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
        if (!this._offlineSavedAt) {
            const snap = this.readOfflineSnapshot();
            if (snap && snap.savedAt) this._offlineSavedAt = snap.savedAt;
        }
        const tLabel = this.formatSavedTimeLabel(this._offlineSavedAt);
        if (this._isOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
            pill.classList.add('is-offline');
            pill.innerText = tLabel ? `Offline Mode (Saved ${tLabel})` : 'Offline Mode';
        } else {
            pill.classList.remove('is-offline');
            pill.innerText = tLabel ? `Offline Ready \u00B7 ${tLabel}` : 'Offline Ready';
        }
    },

    refreshOfflineBackup: async function() {
        const btn = document.getElementById('wsSaveOfflineBtn');
        if (btn) { btn.disabled = true; btn.innerText = 'Saving...'; }
        try {
            await this.loadModule();
            const pill = document.getElementById('wsOfflineStatusPill');
            if (!this._isOffline && pill) {
                pill.innerText = `Offline Ready \u00B7 Saved ${this.formatSavedTimeLabel(this._offlineSavedAt)}`;
            }
        } finally {
            if (btn) { btn.disabled = false; btn.innerText = '\u21BB Save Offline'; }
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
        const resp = await this.api('/api/worship/v2/bootstrap');
        if (!resp.ok || !resp.data) {
            const snap = this.readOfflineSnapshot();
            if (snap && snap.data) {
                this._isOffline = true;
                this._data = snap.data;
                this._loaded = true;
                this.updateOfflineStatusPill();
                this.afterDataLoaded();
                return;
            }
            const box = document.getElementById('worshipSetlistsContainer');
            if (box) {
                box.innerHTML = `<div class="card"><p style="color:#DC2626; text-align:center;">${this.esc((resp.data && resp.data.error) || 'Unable to load Worship Hub data.')}</p></div>`;
            }
            return;
        }

        this._isOffline = false;
        this._data = resp.data;
        this._loaded = true;
        this.saveOfflineSnapshot(resp.data);
        this.afterDataLoaded();
        this.fetchLiveActiveSessions();
        this.startLiveActivePolling();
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
        this.renderLineups();
        this.renderSongs();
        this.renderCalendar();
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
    // SETLISTS, CATEGORIES, DUPLICATE, COPY FOR GC, ROLES & DRAG-AND-DROP ORDER
    // ==========================================================================
    setLineupFilter: function(filter, btn) {
        this._lineupFilter = filter;
        document.querySelectorAll('[data-lineup-filter]').forEach((b) => b.classList.remove('active'));
        if (btn) btn.classList.add('active');
        this.renderLineups();
    },

    getCategoryBadgeClass: function(category) {
        if (category === 'Hataw') return 'cat-hataw';
        if (category === 'Holy Mass / Choir' || category === 'Holy Mass') return 'cat-mass';
        return 'cat';
    },

    renderLineups: function() {
        const container = document.getElementById('worshipSetlistsContainer');
        if (!container) return;

        const today = this.todayYMD();
        const myId = Number(this._data.currentYouthId) || 0;
        const q = (document.getElementById('wsLineupSearch') ? document.getElementById('wsLineupSearch').value : '').trim().toLowerCase();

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

        if (lists.length === 0) {
            container.innerHTML = `
                <div class="card" style="text-align:center; padding:26px;">
                    <p style="color:var(--text-muted); margin-bottom:12px;">No setlists match this filter yet.</p>
                    <button type="button" class="btn btn-primary btn-sm" data-action="open-lineup-modal">+ Create Setlist</button>
                </div>
            `;
            return;
        }

        container.innerHTML = lists.map((l) => this.buildLineupCardHtml(l, myId)).join('');
    },

    buildLineupCardHtml: function(l, myId) {
        const assignments = l.assignments || [];
        const songs = l.songs || [];
        const comments = l.comments || [];
        const cat = l.category || 'Worship / GIG';
        const liveSession = (this._live.activeSessions || []).find((s) => Number(s.setlistId) === Number(l.id));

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
                const hasStems = Boolean(s.stem_vocals_path || s.stem_drums_path || s.stem_bass_path || s.stem_other_path);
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
                                    ${hasStems ? `<span class="ws-chip stems">4-Stems</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
                                    ${hasSynced ? `<span class="ws-chip synced">Synced</span>` : ''}
                                    ${s.youtube_url ? `<span class="ws-chip yt">YT</span>` : ''}
                                </div>
                                ${s.setlist_notes ? `<div style="font-size:0.74rem; color:#B45309; margin-top:2px;">&#x1F4DD; ${this.esc(s.setlist_notes)}</div>` : ''}
                            </div>
                        </div>
                        <div style="display:flex; gap:4px; flex-wrap:wrap; align-items:center;">
                            <button type="button" class="ws-mini-btn studio" data-action="play-playlist" data-setlist-id="${Number(l.id)}" data-index="${idx}">&#x25B6; Stage</button>
                            <button type="button" class="ws-mini-btn" title="Edit Key / Slot / Note" data-action="edit-song-override" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}">&#x1F511;</button>
                            ${idx > 0 ? `<button type="button" class="ws-mini-btn" title="Move Up" data-action="move-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}" data-dir="-1">&uarr;</button>` : ''}
                            ${idx < songs.length - 1 ? `<button type="button" class="ws-mini-btn" title="Move Down" data-action="move-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}" data-dir="1">&darr;</button>` : ''}
                            <button type="button" class="ws-mini-btn danger" title="Remove Song" data-action="remove-lineup-song" data-setlist-id="${Number(l.id)}" data-mapping-id="${Number(s.mapping_id)}">&times;</button>
                        </div>
                    </div>
                `;
            }).join('')}</div>`;

        return `
            <div class="ws-lineup-card ${liveSession ? 'is-live' : ''}">
                <div class="ws-lineup-header">
                    <div>
                        <h3 class="ws-lineup-title">${this.esc(l.name)}</h3>
                        <div class="ws-meta-chips">
                            <span class="ws-chip ${this.getCategoryBadgeClass(cat)}">${this.esc(cat)}</span>
                            <span class="ws-chip date">&#x1F4C5; ${this.esc(l.scheduled_date || 'Date TBA')}${l.service_time ? ' &middot; ' + this.esc(l.service_time) : ''}</span>
                            ${l.rehearsal_date ? `<span class="ws-chip rehearsal">Reh: ${this.esc(l.rehearsal_date)}${l.rehearsal_time ? ' ' + this.esc(l.rehearsal_time) : ''}</span>` : ''}
                            ${l.venue ? `<span class="ws-chip">&#x1F4CD; ${this.esc(l.venue)}</span>` : ''}
                            ${l.theme ? `<span class="ws-chip">${this.esc(l.theme)}</span>` : ''}
                            ${l.status === 'Draft' ? `<span class="ws-chip status-pending">Draft</span>` : ''}
                            ${liveSession ? `<span class="ws-chip live">&#x25CF; LIVE MD (${Number(liveSession.viewerCount) || 0})</span>` : ''}
                        </div>
                        ${l.notes ? `<p style="font-size:0.81rem; color:#57534E; margin:7px 0 0 0;">${this.esc(l.notes)}</p>` : ''}
                    </div>
                    <div class="ws-lineup-actions">
                        ${songs.length > 0 ? `<button type="button" class="btn btn-sm ws-btn-emerald" data-action="play-playlist" data-setlist-id="${Number(l.id)}" data-index="0">&#x25B6; Stage Player</button>` : ''}
                        ${songs.length > 0 ? (liveSession
                            ? `<button type="button" class="ws-mini-btn play" data-action="join-live-md" data-setlist-id="${Number(l.id)}">&#x1F4E1; Join Live</button>`
                            : `<button type="button" class="ws-mini-btn studio" data-action="start-live-md" data-setlist-id="${Number(l.id)}">&#x1F4E1; Start Live MD</button>`) : ''}
                        <button type="button" class="ws-mini-btn" data-action="copy-setlist-gc" data-setlist-id="${Number(l.id)}" title="Copy formatted lineup for Messenger / GC">&#x1F4CB; Copy GC</button>
                        <button type="button" class="ws-mini-btn" data-action="duplicate-setlist" data-setlist-id="${Number(l.id)}" title="Duplicate as Draft">&#x2398; Duplicate</button>
                        <button type="button" class="ws-mini-btn" data-action="notify-team" data-setlist-id="${Number(l.id)}">&#x1F514; Remind</button>
                        <button type="button" class="ws-mini-btn" data-action="open-lineup-modal" data-setlist-id="${Number(l.id)}">Edit</button>
                        ${this._data.canDelete ? `<button type="button" class="ws-mini-btn danger" data-action="delete-lineup" data-setlist-id="${Number(l.id)}" title="Delete Setlist">&#x1F5D1;&#xFE0F;</button>` : ''}
                    </div>
                </div>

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
                            <h4>Song Order (${songs.length})</h4>
                            <div style="display:flex; gap:4px;">
                                <button type="button" class="ws-mini-btn play" data-action="open-import-modal" data-setlist-id="${Number(l.id)}">+ Import</button>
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
            const hasStems = Boolean(s.stem_vocals_path || s.stem_drums_path || s.stem_bass_path || s.stem_other_path);
            const hasAudio = Boolean(s.local_audio_path || s.audio_url);
            return `
                <div class="ws-picker-row">
                    <div style="min-width:0; flex:1;">
                        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                            <strong style="font-size:0.88rem;">${this.esc(s.title)}</strong>
                            <span class="ws-chip key">${this.esc(s.song_key || 'N/A')}</span>
                            <span class="ws-chip ${this.getCategoryBadgeClass(s.category)}">${this.esc(s.category || 'Worship')}</span>
                            ${hasChords ? `<span class="ws-chip chords">Chords</span>` : ''}
                            ${hasStems ? `<span class="ws-chip stems">4-Stems</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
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
                        <button type="button" class="ws-mini-btn studio" data-action="switch-subtab" data-tab="setlists">View Setlist</button>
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
    // SONGBOOK & DIRECT AUDIO / 4-STEM UPLOADS
    // ==========================================================================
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
        else if (this._songFilter === 'audio') songs = songs.filter((s) => Boolean(s.local_audio_path || s.audio_url));
        else if (this._songFilter === 'stems') songs = songs.filter((s) => Boolean(s.stem_vocals_path || s.stem_drums_path || s.stem_bass_path || s.stem_other_path));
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
            const hasStems = Boolean(s.stem_vocals_path || s.stem_drums_path || s.stem_bass_path || s.stem_other_path);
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
                            ${hasStems ? `<span class="ws-chip stems">4-Stems</span>` : (hasAudio ? `<span class="ws-chip audio">MP3</span>` : '')}
                            ${hasSynced ? `<span class="ws-chip synced">Synced</span>` : ''}
                            ${s.youtube_url ? `<span class="ws-chip yt">YT</span>` : ''}
                            <span class="ws-chip">${lastSung} &middot; ${usage}x</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <button type="button" class="ws-mini-btn studio" data-action="open-studio-song" data-song-id="${Number(s.id)}">&#x25B6; Stage Player</button>
                        <button type="button" class="ws-mini-btn" data-action="open-song-modal" data-song-id="${Number(s.id)}">Edit / Stems</button>
                        ${this._data.canDelete ? `<button type="button" class="ws-mini-btn danger" data-action="delete-song" data-song-id="${Number(s.id)}">&#x1F5D1;&#xFE0F;</button>` : ''}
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
                ? 'Song saved & added to setlist! Upload a practice MP3 or 4-stems below if needed.'
                : 'Song saved! You can now upload a practice MP3 or 4-stems below (or close this window).';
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
            { key: 'main',   label: '&#x1F3A7; Full Practice Track (MP3/WAV)', col: 'local_audio_path' },
            { key: 'vocals', label: '&#x1F3A4; Stem 1: Vocals',                col: 'stem_vocals_path' },
            { key: 'drums',  label: '&#x1F941; Stem 2: Drums',                 col: 'stem_drums_path' },
            { key: 'bass',   label: '&#x1F3B8; Stem 3: Bass',                  col: 'stem_bass_path' },
            { key: 'other',  label: '&#x1F3B9; Stem 4: Keys / Guitars / Other', col: 'stem_other_path' }
        ];

        box.innerHTML = slots.map((sl) => {
            const has = Boolean(song[sl.col]);
            return `
                <div class="ws-upload-slot ${has ? 'has-file' : ''}">
                    <div style="font-weight:800; margin-bottom:6px;">${sl.label}</div>
                    <div style="font-size:0.74rem; color:${has ? '#047857' : '#6B655F'}; margin-bottom:6px;">
                        ${has ? '&#x2705; Uploaded on FOG Server' : 'Not uploaded yet'}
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

        const raw = (song.chordpro || '').trim();
        st.sections = [];
        st.syncableLineIndices = [];

        if (!raw) {
            this.renderSectionRibbon();
            sheet.innerHTML = `
                <div style="text-align:center; padding:32px; font-family:system-ui,sans-serif;">
                    <p style="color:#78716C; margin-bottom:12px;">No ChordPro chart added for <strong>${this.esc(song.title)}</strong> yet.</p>
                    <button type="button" class="btn btn-primary btn-sm" data-action="edit-studio-song">&#x270F;&#xFE0F; Add Chords &amp; Lyrics</button>
                </div>
            `;
            return;
        }

        const activeTimings = st.syncRecording ? st.syncDraftTimings : st.syncTimings;
        const syncMap = new Map(activeTimings.map((t) => [t.lineIdx, t.time]));
        const nextStampLineIdx = st.syncRecording && st.syncNextCursor < st.syncableLineIndices.length
            ? st.syncableLineIndices[st.syncNextCursor]
            : -1;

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
            const isNext = st.syncRecording && (st.syncableLineIndices.length - 1 === st.syncNextCursor);
            const lineCls = [
                'ws-chord-line',
                hasTime ? 'is-synced' : '',
                isActive ? 'is-active-sync' : '',
                isNext ? 'is-next-stamp' : ''
            ].filter(Boolean).join(' ');

            return `<div class="${lineCls}" data-line-idx="${lineIdx}"${hasTime ? ` data-sync-time="${syncTime}"` : ''}>${hasTime ? `<span class="ws-line-ts">${this.esc(this.fmtTime(syncTime))}</span>` : ''}${segs.map((seg) => {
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

    renderSectionRibbon: function() {
        const ribbon = document.getElementById('wsStageSectionRibbon');
        if (!ribbon) return;
        const secs = this._studio.sections || [];
        if (secs.length === 0) {
            ribbon.style.display = 'none';
            ribbon.innerHTML = '';
            return;
        }
        ribbon.style.display = 'flex';
        ribbon.innerHTML = secs.map((sec) => `
            <button type="button" class="ws-section-pill ${this._studio.activeSectionIdx === sec.idx ? 'active' : ''}" data-action="jump-section" data-section-idx="${sec.idx}">${this.esc(sec.name)}</button>
        `).join('');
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
        document.querySelectorAll('#wsStageSectionRibbon .ws-section-pill').forEach((p) => {
            p.classList.toggle('active', Number(p.dataset.sectionIdx) === sectionIdx);
        });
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
    // 1-PASS TAP-TO-SYNC RECORDER & SYNCED PLAYBACK HIGHLIGHTING
    // ==========================================================================
    toggleSyncRecorder: function() {
        const st = this._studio;
        if (!st.hasPlayableAudio) {
            return alert('Upload or attach a practice MP3 / 4-stems first to record audio-synced chord timings.');
        }
        st.syncRecording = !st.syncRecording;
        const bar = document.getElementById('wsSyncRecorderBar');
        const btn = document.getElementById('wsSyncToggleBtn');
        if (st.syncRecording) {
            st.syncDraftTimings = [];
            st.syncNextCursor = 0;
            this.closeToolsDrawer();
            if (bar) bar.style.display = 'flex';
            if (btn) btn.classList.add('active');
            this.updateSyncRecorderStatus();
        } else {
            if (bar) bar.style.display = 'none';
            if (btn) btn.classList.remove('active');
        }
        this.renderChordProSheet();
    },

    updateSyncRecorderStatus: function() {
        const el = document.getElementById('wsSyncRecorderStatus');
        if (!el) return;
        const st = this._studio;
        const total = st.syncableLineIndices.length;
        const stamped = st.syncDraftTimings.length;
        if (st.syncNextCursor >= total && total > 0) {
            el.innerText = `All ${total} lines stamped! Tap "Save Sync" to store.`;
        } else {
            el.innerText = `Stamped ${stamped}/${total} lines — Press Space or tap Stamp as the green line starts`;
        }
    },

    stampNextSyncLine: function() {
        const st = this._studio;
        if (!st.syncRecording || !window.WorshipAudioEngine) return;
        if (st.syncNextCursor >= st.syncableLineIndices.length) return;
        const lineIdx = st.syncableLineIndices[st.syncNextCursor];
        const curTime = Math.round((window.WorshipAudioEngine.getState().currentTime || 0) * 100) / 100;
        st.syncDraftTimings.push({ lineIdx, time: curTime });
        st.syncNextCursor++;
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        const sheet = document.getElementById('wsStudioChordSheet');
        const nextIdx = st.syncableLineIndices[st.syncNextCursor];
        if (sheet && nextIdx !== undefined) {
            const nextEl = sheet.querySelector(`[data-line-idx="${nextIdx}"]`);
            if (nextEl) sheet.scrollTo({ top: Math.max(0, nextEl.offsetTop - 90), behavior: 'smooth' });
        }
    },

    saveSyncTimings: async function() {
        if (!this.guardOnlineWrite('Save audio sync')) return;
        const st = this._studio;
        if (!st.song) return;
        const resp = await this.api(`/api/worship/v2/songs/${st.song.id}/sync`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sync_timings: st.syncDraftTimings })
        });
        if (!resp.ok) return alert((resp.data && resp.data.error) || 'Failed to save sync timings.');
        st.syncTimings = resp.data.sync_timings || [];
        st.song.sync_timings = JSON.stringify(st.syncTimings);
        st.syncRecording = false;
        const bar = document.getElementById('wsSyncRecorderBar');
        const btn = document.getElementById('wsSyncToggleBtn');
        if (bar) bar.style.display = 'none';
        if (btn) btn.classList.remove('active');
        this.renderChordProSheet();
        await this.loadModule();
        alert(`Saved ${st.syncTimings.length} synced line markers!`);
    },

    clearSyncTimings: async function() {
        if (!this.guardOnlineWrite('Clear audio sync')) return;
        const st = this._studio;
        if (!st.song) return;
        if (!window.confirm('Clear all saved audio-sync timings for this song?')) return;
        const resp = await this.api(`/api/worship/v2/songs/${st.song.id}/sync`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sync_timings: [] })
        });
        if (!resp.ok) return alert('Failed to clear sync timings.');
        st.syncTimings = [];
        st.syncDraftTimings = [];
        st.syncNextCursor = 0;
        st.activeSyncLineIdx = -1;
        st.song.sync_timings = null;
        this.updateSyncRecorderStatus();
        this.renderChordProSheet();
        await this.loadModule();
    },

    updateSyncedPlaybackLine: function(curTime) {
        const st = this._studio;
        if (st.syncRecording || !st.syncTimings || st.syncTimings.length === 0) return;
        let matchedIdx = -1;
        for (let i = 0; i < st.syncTimings.length; i++) {
            if (curTime + 0.08 >= st.syncTimings[i].time) {
                matchedIdx = st.syncTimings[i].lineIdx;
            } else {
                break;
            }
        }
        if (matchedIdx === st.activeSyncLineIdx) return;
        st.activeSyncLineIdx = matchedIdx;

        const sheet = document.getElementById('wsStudioChordSheet');
        if (!sheet) return;
        sheet.querySelectorAll('.ws-chord-line.is-active-sync').forEach((el) => el.classList.remove('is-active-sync'));
        if (matchedIdx >= 0) {
            const activeEl = sheet.querySelector(`.ws-chord-line[data-line-idx="${matchedIdx}"]`);
            if (activeEl) {
                activeEl.classList.add('is-active-sync');
                sheet.scrollTo({ top: Math.max(0, activeEl.offsetTop - 72), behavior: 'smooth' });
            }
        }
    },

    // ==========================================================================
    // LIVE MD PHONE SYNC (HOST-CLIENT SSE SESSION)
    // ==========================================================================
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
        banner.style.display = 'flex';
        banner.innerHTML = `
            <div class="ws-live-banner-info">
                <span class="ws-live-dot"></span>
                <strong>Live MD Active:</strong>
                <span>${this.esc(first.setlistName || 'Worship Setlist')}</span>
                ${first.songTitle ? `<span>&middot; Now: <strong>${this.esc(first.songTitle)}</strong></span>` : ''}
                <span style="opacity:0.85;">(${Number(first.viewerCount) || 0} connected)</span>
            </div>
            <button type="button" class="btn btn-sm" style="background:#FFFFFF; color:#065F46; font-weight:800;" data-action="join-live-md" data-setlist-id="${Number(first.setlistId)}">&#x1F4E1; Join Live</button>
        `;
    },

    startLiveMdSession: async function(setlistId) {
        if (!this.guardOnlineWrite('Start Live MD')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) {
            return alert('Add at least one song to this setlist before starting Live MD.');
        }
        this.disconnectLiveStream();
        this._live.mode = 'host';
        this._live.setlistId = setlistId;
        this._live.lastCueSeq = 0;

        const studioOpen = document.getElementById('worshipStudioModal').classList.contains('active');
        if (!studioOpen || this._studio.setlistId !== setlistId) {
            await this.playLineupPlaylist(setlistId, 0);
        }

        const st = this._studio;
        await this.broadcastLiveState({
            claimHost: true,
            songIndex: st.playlistIndex,
            songId: st.song ? st.song.id : null,
            songTitle: st.song ? st.song.title : '',
            overrideKey: st.song ? this.formatKeyName(st.baseKey, st.transpose) : '',
            transpose: st.transpose,
            sectionIdx: st.activeSectionIdx,
            sectionName: ''
        });
        this.connectLiveStream(setlistId);
        this.renderStageLiveUi();
        this.showLiveCueToast('Live MD Started — Band phones can now Join Live!');
        this.fetchLiveActiveSessions();
    },

    joinLiveMdSession: async function(setlistId) {
        if (!this.guardOnlineWrite('Join Live MD')) return;
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) {
            return alert('This setlist has no songs loaded yet.');
        }
        this.disconnectLiveStream();
        this._live.mode = 'follower';
        this._live.setlistId = setlistId;
        this._live.lastCueSeq = 0;

        const stateResp = await this.api(`/api/worship/v2/live/${setlistId}/state`);
        const initState = (stateResp.ok && stateResp.data) ? stateResp.data : null;
        const startIdx = (initState && initState.active && Number.isInteger(initState.songIndex))
            ? Math.max(0, Math.min(sl.songs.length - 1, initState.songIndex))
            : 0;

        await this.playLineupPlaylist(setlistId, startIdx);
        this.connectLiveStream(setlistId);
        if (initState && initState.active) {
            await this.applyFollowerLiveState(initState);
        }
        this.renderStageLiveUi();
        this.showLiveCueToast('Joined Live MD — Synced with Musical Director');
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

    applyFollowerLiveState: async function(state) {
        if (!state) return;
        if (!state.active) {
            this.showLiveCueToast('Live MD session ended.');
            this.leaveLiveMdSession();
            return;
        }

        const st = this._studio;
        // Preserve musician's own view (Chords/1-4-5/Lyrics), personal Capo, fontSize, and Dark/Light theme!
        const preservedView = st.view;
        const preservedCapo = st.capo;
        const preservedFont = st.fontSize;

        if (state.songId && (!st.song || Number(st.song.id) !== Number(state.songId))) {
            const nextIdx = st.playlist.findIndex((p) => Number(p.songId) === Number(state.songId));
            if (nextIdx >= 0) {
                const item = st.playlist[nextIdx];
                await this.openStudioForSong(item.songId, state.overrideKey || item.overrideKey, st.playlist, nextIdx, {
                    preservePersonal: true,
                    preservedView,
                    preservedCapo,
                    preservedFont
                });
            }
        }

        if (typeof state.transpose === 'number' && state.transpose !== st.transpose) {
            st.transpose = state.transpose;
            this.renderChordProSheet();
        }

        if (Number.isInteger(state.sectionIdx) && state.sectionIdx >= 0 && state.sectionIdx !== st.activeSectionIdx) {
            this.jumpToSection(state.sectionIdx, false);
        }

        if (state.cueSeq && state.cueSeq > this._live.lastCueSeq && state.cueText) {
            this._live.lastCueSeq = state.cueSeq;
            this.showLiveCueToast(`MD Cue: ${state.cueText}`);
        }
    },

    broadcastLiveState: async function(patch) {
        if (this._live.mode !== 'host' || !this._live.setlistId) return;
        await this.api(`/api/worship/v2/live/${this._live.setlistId}/state`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch)
        });
    },

    broadcastLiveCue: async function(cueText) {
        if (!cueText) return;
        await this.broadcastLiveState({ cueText });
        this.showLiveCueToast(`Sent Cue: ${cueText}`);
    },

    endLiveMdSession: async function() {
        const sid = this._live.setlistId;
        if (sid && this._live.mode === 'host') {
            await this.api(`/api/worship/v2/live/${sid}/state`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ active: false })
            });
        }
        this.disconnectLiveStream();
        this._live.mode = 'off';
        this._live.setlistId = 0;
        this._live.viewerCount = 0;
        this.renderStageLiveUi();
        this.fetchLiveActiveSessions();
    },

    leaveLiveMdSession: function() {
        this.disconnectLiveStream();
        this._live.mode = 'off';
        this._live.setlistId = 0;
        this._live.viewerCount = 0;
        this.renderStageLiveUi();
    },

    showLiveCueToast: function(text) {
        const toast = document.getElementById('wsLiveCueToast');
        if (!toast) return;
        toast.innerText = text;
        toast.style.display = 'block';
        if (this._live.cueToastTimer) clearTimeout(this._live.cueToastTimer);
        this._live.cueToastTimer = setTimeout(() => {
            toast.style.display = 'none';
        }, 4800);
    },

    renderStageLiveUi: function() {
        const pill = document.getElementById('wsStageLivePill');
        const panel = document.getElementById('wsStageLiveMdPanel');
        const mode = this._live.mode;
        const setlistId = this._studio.setlistId;

        if (pill) {
            if (mode === 'host') {
                pill.style.display = 'inline-flex';
                pill.innerText = `MD LIVE (${this._live.viewerCount})`;
            } else if (mode === 'follower') {
                pill.style.display = 'inline-flex';
                pill.innerText = 'FOLLOWING MD';
            } else {
                pill.style.display = 'none';
            }
        }

        if (!panel) return;
        if (!setlistId && mode === 'off') {
            panel.style.display = 'none';
            panel.innerHTML = '';
            return;
        }

        panel.style.display = 'block';
        if (mode === 'host') {
            const cues = ['Repeat Chorus', 'Go to Bridge', 'Soft Pads', 'Build Up', 'A Cappella', 'End Song'];
            panel.innerHTML = `
                <div class="ws-livemd-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <strong style="color:#34D399; font-size:0.84rem;">&#x1F4E1; Live MD Broadcasting (${this._live.viewerCount} connected)</strong>
                        <button type="button" class="ws-mini-btn danger" data-action="end-live-md">End Live MD</button>
                    </div>
                    <div class="ws-cue-chips">
                        ${cues.map((c) => `<button type="button" class="ws-cue-chip" data-action="send-live-cue" data-cue="${this.esc(c)}">${this.esc(c)}</button>`).join('')}
                    </div>
                    <form data-action="send-custom-cue" style="display:flex; gap:6px; margin-top:8px;">
                        <input type="text" class="form-control" placeholder="Send custom cue (e.g., Acoustic only on Verse 2)..." style="font-size:0.8rem; padding:5px 9px; background:#0F172A; color:#FFFFFF; border-color:#334155;">
                        <button type="submit" class="ws-ctrl-btn active">Send</button>
                    </form>
                </div>
            `;
        } else if (mode === 'follower') {
            panel.innerHTML = `
                <div class="ws-livemd-box" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                    <span style="font-size:0.82rem; color:#ECFDF5;"><strong>Following Live MD</strong> &mdash; Your personal View, Capo, Font &amp; Theme stay locked.</span>
                    <button type="button" class="ws-mini-btn danger" data-action="leave-live-md">Leave Live</button>
                </div>
            `;
        } else {
            panel.innerHTML = `
                <div class="ws-livemd-box" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                    <span style="font-size:0.82rem; color:#CBD5E1;">Sync song switches, section jumps &amp; live cues to all band phones.</span>
                    <button type="button" class="ws-ctrl-btn active" data-action="start-live-md" data-setlist-id="${Number(setlistId)}">&#x1F4E1; Start Live MD</button>
                </div>
            `;
        }
    },

    // ==========================================================================
    // STAGE TRAXX 95% FULLSCREEN FOCUS PLAYER + WAKE LOCK + AUDIO DECK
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
        if (btn) btn.innerHTML = this._studio.darkStage ? '&#x2600;' : '&#x263E;';
    },

    toggleDarkStageMode: function() {
        this._studio.darkStage = !this._studio.darkStage;
        try { localStorage.setItem(this.DARK_STAGE_KEY, this._studio.darkStage ? '1' : '0'); } catch (_) {}
        this.applyDarkStageTheme();
    },

    toggleDockCollapse: function() {
        this._studio.dockMinimized = !this._studio.dockMinimized;
        const dock = document.getElementById('wsStageDock');
        const expand = document.getElementById('wsDockExpandBtn');
        if (dock) dock.classList.toggle('is-minimized', this._studio.dockMinimized);
        if (expand) expand.style.display = this._studio.dockMinimized ? 'inline-block' : 'none';
    },

    toggleToolsDrawer: function() {
        if (this._studio.toolsOpen) this.closeToolsDrawer();
        else this.openToolsDrawer();
    },

    openToolsDrawer: function() {
        this._studio.toolsOpen = true;
        const d = document.getElementById('wsStageToolsDrawer');
        const b = document.getElementById('wsStageToolsBackdrop');
        if (d) d.style.display = 'block';
        if (b) b.style.display = 'block';
        this.renderStageLiveUi();
    },

    closeToolsDrawer: function() {
        this._studio.toolsOpen = false;
        const d = document.getElementById('wsStageToolsDrawer');
        const b = document.getElementById('wsStageToolsBackdrop');
        if (d) d.style.display = 'none';
        if (b) b.style.display = 'none';
    },

    playLineupPlaylist: async function(setlistId, startIndex) {
        const sl = (this._data.setlists || []).find((s) => s.id === setlistId);
        if (!sl || !sl.songs || sl.songs.length === 0) return;
        const playlist = sl.songs.map((s) => ({
            songId: s.song_id || s.id,
            overrideKey: s.override_key || '',
            setlistId: sl.id,
            setlistName: sl.name,
            slotLabel: s.slot_label || '',
            setlistNote: s.setlist_notes || ''
        }));
        const idx = Math.max(0, Math.min(playlist.length - 1, startIndex || 0));
        const item = playlist[idx];
        await this.openStudioForSong(item.songId, item.overrideKey, playlist, idx);
    },

    openStudioForSong: async function(songId, overrideKey, playlist, playlistIndex, opts = {}) {
        const song = (this._data.songs || []).find((s) => s.id === Number(songId));
        if (!song) return alert('Song not found in songbook.');

        this.stopAutoScroll();
        this.closeChordDiagramPopover();
        this.closeToolsDrawer();
        if (window.WorshipAudioEngine) {
            window.WorshipAudioEngine.stop();
            window.WorshipAudioEngine.stopMetronome();
        }

        const st = this._studio;
        st.song = song;
        st.playlist = Array.isArray(playlist) ? playlist : [];
        st.playlistIndex = playlistIndex || 0;
        st.setlistId = (st.playlist[0] && st.playlist[0].setlistId) ? Number(st.playlist[0].setlistId) : 0;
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
        st.activeSyncLineIdx = -1;
        st.syncRecording = false;
        st.syncDraftTimings = [];
        st.syncNextCursor = 0;
        st.syncTimings = this.parseSyncArray(song.sync_timings);

        document.getElementById('wsStudioCapo').value = String(st.capo);
        document.getElementById('wsDeckTempo').value = '1';
        document.getElementById('wsDeckTempoVal').innerText = '100%';
        document.getElementById('wsDeckLoopBtn').innerText = '\u{1F501} Off';
        document.getElementById('wsDeckLoopBtn').classList.remove('active');
        document.getElementById('wsDeckLoopInfo').innerText = '';
        document.getElementById('wsMetroBtn').classList.remove('active');
        document.getElementById('wsSyncRecorderBar').style.display = 'none';
        document.getElementById('wsSyncToggleBtn').classList.remove('active');

        document.getElementById('wsStudioTitle').innerText = song.title;
        document.getElementById('wsStudioMeta').innerHTML = `
            <span class="ws-chip">${this.esc(song.artist || 'Unknown Artist')}</span>
            <span class="ws-chip key">Master: ${this.esc(song.song_key || 'N/A')}</span>
            ${overrideKey ? `<span class="ws-chip override">Setlist Key: ${this.esc(overrideKey)}</span>` : ''}
            ${song.bpm ? `<span class="ws-chip">${this.esc(song.bpm)} BPM &middot; ${this.esc(song.time_signature || '4/4')}</span>` : ''}
            ${st.playlist.length > 1 ? `<span class="ws-chip">${st.playlistIndex + 1} / ${st.playlist.length}</span>` : ''}
        `;

        const prevBtn = document.getElementById('wsDockPrevBtn');
        const nextBtn = document.getElementById('wsDockNextBtn');
        if (prevBtn) prevBtn.style.display = st.playlist.length > 1 ? 'inline-flex' : 'none';
        if (nextBtn) nextBtn.style.display = st.playlist.length > 1 ? 'inline-flex' : 'none';

        const pdfBtn = document.getElementById('wsStudioPdfBtn');
        if (pdfBtn) pdfBtn.style.display = song.chord_chart_url ? 'inline-block' : 'none';

        const arrBox = document.getElementById('wsStudioArrangementBox');
        const plItem = st.playlist[st.playlistIndex];
        const plNote = plItem ? [plItem.slotLabel ? `[${plItem.slotLabel}]` : '', plItem.setlistNote].filter(Boolean).join(' ') : '';
        const combinedArr = [song.arrangement_notes, plNote].filter(Boolean).join('  |  ');
        arrBox.style.display = combinedArr ? 'block' : 'none';
        arrBox.innerText = combinedArr ? `Roadmap: ${combinedArr}` : '';

        this.applyDarkStageTheme();
        this.setStudioView(st.view);
        document.getElementById('worshipStudioModal').classList.add('active');
        const sheet = document.getElementById('wsStudioChordSheet');
        if (sheet) sheet.scrollTop = 0;

        this.requestWakeLock();
        this.renderStageLiveUi();
        await this.setupStudioMedia(song);

        if (this._live.mode === 'host' && st.setlistId === this._live.setlistId) {
            this.broadcastLiveState({
                songIndex: st.playlistIndex,
                songId: song.id,
                songTitle: song.title,
                overrideKey: this.formatKeyName(st.baseKey, st.transpose),
                transpose: st.transpose,
                sectionIdx: -1,
                sectionName: ''
            });
        }
    },

    setupStudioMedia: async function(song) {
        const deck = document.getElementById('wsStudioAudioDeck');
        const dockPlay = document.getElementById('wsDockPlayBtn');
        const ytBox = document.getElementById('wsStudioYtContainer');
        const toggleYtBtn = document.getElementById('wsToggleYtBtn');
        const loadMsg = document.getElementById('wsDeckLoadStatus');
        const stemsBox = document.getElementById('wsStemsMixerContainer');

        ytBox.innerHTML = '';
        ytBox.style.display = 'none';
        stemsBox.style.display = 'none';
        stemsBox.innerHTML = '';

        const trackMap = {};
        if (song.stem_vocals_path) trackMap.vocals = `/api/worship/v2/media/${song.stem_vocals_path}`;
        if (song.stem_drums_path)  trackMap.drums  = `/api/worship/v2/media/${song.stem_drums_path}`;
        if (song.stem_bass_path)   trackMap.bass   = `/api/worship/v2/media/${song.stem_bass_path}`;
        if (song.stem_other_path)  trackMap.other  = `/api/worship/v2/media/${song.stem_other_path}`;
        if (song.local_audio_path) trackMap.main   = `/api/worship/v2/media/${song.local_audio_path}`;
        else if (song.audio_url)   trackMap.main   = this.formatMediaUrl(song.audio_url);

        const hasAudio = Object.keys(trackMap).length > 0 && !this._isOffline;
        const hasYt = Boolean(this.extractYoutubeId(song.youtube_url)) && !this._isOffline;
        this._studio.hasPlayableAudio = hasAudio;
        if (toggleYtBtn) toggleYtBtn.style.display = hasYt ? 'inline-block' : 'none';

        if (hasAudio && window.WorshipAudioEngine) {
            deck.style.display = 'block';
            if (dockPlay) dockPlay.style.display = 'inline-flex';
            loadMsg.style.display = 'block';
            loadMsg.innerText = 'Decoding audio tracks for real-time key shifting...';

            try {
                const res = await window.WorshipAudioEngine.loadTracks(trackMap);
                if (!res.ok) throw new Error(res.error || 'Could not decode audio.');
                loadMsg.style.display = 'none';

                const isStems = res.mode === 'stems';
                document.getElementById('wsDeckModeBadge').innerText = isStems
                    ? `4-Stem Rehearsal Mixer + Key Shifter (${res.stems.length} Stems)`
                    : 'Real-Time Audio Key-Shifter & Tempo Deck';

                window.WorshipAudioEngine.setSemitones(this._studio.deckSemitones);
                window.WorshipAudioEngine.setTempo(1.0);
                this.updateDeckPitchLabel();

                if (isStems) this.renderStemsMixer(res.stems);
            } catch (err) {
                loadMsg.style.display = 'block';
                loadMsg.innerText = `Audio decode note: ${err.message}. Upload MP3 directly via Edit / Stems for reliable key shifting.`;
            }
        } else {
            deck.style.display = 'none';
            if (dockPlay) dockPlay.style.display = 'none';
        }
    },

    renderStemsMixer: function(availableStems) {
        const box = document.getElementById('wsStemsMixerContainer');
        if (!box) return;
        const meta = {
            vocals: { icon: '&#x1F3A4;', label: 'Vocals' },
            drums:  { icon: '&#x1F941;', label: 'Drums' },
            bass:   { icon: '&#x1F3B8;', label: 'Bass' },
            other:  { icon: '&#x1F3B9;', label: 'Keys / Guitars' }
        };
        const st = window.WorshipAudioEngine.getState().stemState;
        box.style.display = 'grid';
        box.innerHTML = availableStems.map((slot) => {
            const info = meta[slot] || { icon: '&#x1F3B5;', label: slot };
            const s = st[slot] || { volume: 1, muted: false, solo: false };
            return `
                <div class="ws-stem-strip">
                    <div class="ws-stem-head">
                        <span>${info.icon} ${this.esc(info.label)}</span>
                        <div style="display:flex; gap:4px;">
                            <button type="button" class="ws-stem-btn ${s.muted ? 'muted' : ''}" id="wsStemMute_${this.esc(slot)}" data-action="stem-mute" data-slot="${this.esc(slot)}">M</button>
                            <button type="button" class="ws-stem-btn ${s.solo ? 'solo' : ''}" id="wsStemSolo_${this.esc(slot)}" data-action="stem-solo" data-slot="${this.esc(slot)}">S</button>
                        </div>
                    </div>
                    <input type="range" min="0" max="1.25" step="0.05" value="${Number(s.volume)}" style="width:100%; accent-color:#10B981;" data-action="stem-vol" data-slot="${this.esc(slot)}">
                </div>
            `;
        }).join('');
    },

    setStemVol: function(slot, val) {
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.setStemVolume(slot, parseFloat(val));
    },

    toggleStemMute: function(slot) {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.toggleStemMute(slot);
        const s = window.WorshipAudioEngine.getState().stemState[slot];
        const btn = document.getElementById(`wsStemMute_${slot}`);
        if (btn && s) btn.classList.toggle('muted', s.muted);
    },

    toggleStemSolo: function(slot) {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.toggleStemSolo(slot);
        const s = window.WorshipAudioEngine.getState().stemState[slot];
        const btn = document.getElementById(`wsStemSolo_${slot}`);
        if (btn && s) btn.classList.toggle('solo', s.solo);
    },

    bindAudioCallbacks: function() {
        if (!window.WorshipAudioEngine) return;
        window.WorshipAudioEngine.setCallbacks({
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
                if (remEl && dur > 0) remEl.innerText = '-' + this.fmtTime(Math.max(0, dur - cur));
                this.updateSyncedPlaybackLine(cur);
            },
            onStateChange: (state) => {
                const playBtn = document.getElementById('wsDeckPlayBtn');
                const dockPlay = document.getElementById('wsDockPlayBtn');
                if (playBtn) playBtn.innerText = state.isPlaying ? '\u23F8 Pause' : '\u25B6 Play';
                if (dockPlay) dockPlay.innerHTML = state.isPlaying ? '&#x23F8;' : '&#x25B6;';
                const durEl = document.getElementById('wsDeckTimeDur');
                const remEl = document.getElementById('wsDeckTimeRem');
                if (durEl && state.duration > 0) durEl.innerText = this.fmtTime(state.duration);
                if (remEl && state.duration > 0) remEl.innerText = '-' + this.fmtTime(Math.max(0, state.duration - state.currentTime));
            },
            onEnded: () => {
                if (this._studio.playlist.length > 1 && this._studio.playlistIndex < this._studio.playlist.length - 1) {
                    this.studioNextSong();
                }
            }
        });
    },

    fmtTime: function(sec) {
        const s = Math.max(0, Math.floor(sec || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    },

    deckTogglePlay: async function() {
        if (!window.WorshipAudioEngine) return;
        const st = window.WorshipAudioEngine.getState();
        if (st.isPlaying) window.WorshipAudioEngine.pause();
        else await window.WorshipAudioEngine.play();
    },

    deckStop: function() {
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.stop();
    },

    deckSeek: function(val) {
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.seek(parseFloat(val));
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
        document.getElementById('wsDeckTempoVal').innerText = `${Math.round(t * 100)}%`;
        if (window.WorshipAudioEngine) window.WorshipAudioEngine.setTempo(t);
    },

    markLoopPoint: function(which) {
        if (!window.WorshipAudioEngine) return;
        const cur = window.WorshipAudioEngine.getState().currentTime;
        if (which === 'a') this._studio.loopA = cur;
        else this._studio.loopB = cur;
        window.WorshipAudioEngine.setLoopPoints(this._studio.loopA, this._studio.loopB, this._studio.loopEnabled);
        document.getElementById('wsDeckLoopInfo').innerText = `${this.fmtTime(this._studio.loopA)}-${this.fmtTime(this._studio.loopB)}`;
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
        btn.innerText = this._studio.loopEnabled ? '\u{1F501} On' : '\u{1F501} Off';
        btn.classList.toggle('active', this._studio.loopEnabled);
        document.getElementById('wsDeckLoopInfo').innerText = `${this.fmtTime(this._studio.loopA)}-${this.fmtTime(this._studio.loopB)}`;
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
        document.getElementById('wsStudioCapo').value = '0';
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

    setStudioView: function(view) {
        this._studio.view = view;
        document.getElementById('wsViewChordsBtn').classList.toggle('active', view === 'chords');
        document.getElementById('wsViewNashvilleBtn').classList.toggle('active', view === 'nashville');
        document.getElementById('wsViewLyricsBtn').classList.toggle('active', view === 'lyrics');
        this.renderChordProSheet();
    },

    adjustStudioFont: function(delta) {
        this._studio.fontSize = Math.max(12, Math.min(28, this._studio.fontSize + delta));
        this.renderChordProSheet();
    },

    toggleAutoScroll: function() {
        const btn = document.getElementById('wsAutoScrollBtn');
        if (this._studio.autoScrollTimer) {
            this.stopAutoScroll();
            return;
        }
        const sheet = document.getElementById('wsStudioChordSheet');
        if (!sheet) return;
        if (btn) btn.classList.add('active');
        this._studio.autoScrollTimer = setInterval(() => {
            if (Date.now() < this._studio.autoScrollPausedUntil) return;
            sheet.scrollTop += 1;
            if (sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 2) {
                this.stopAutoScroll();
            }
        }, 62);
    },

    stopAutoScroll: function() {
        if (this._studio.autoScrollTimer) {
            clearInterval(this._studio.autoScrollTimer);
            this._studio.autoScrollTimer = null;
        }
        const btn = document.getElementById('wsAutoScrollBtn');
        if (btn) btn.classList.remove('active');
    },

    toggleStudioMetronome: async function() {
        if (!window.WorshipAudioEngine || !this._studio.song) return;
        const on = await window.WorshipAudioEngine.toggleMetronome(this._studio.song.bpm || 72, this._studio.song.time_signature || '4/4');
        const btn = document.getElementById('wsMetroBtn');
        if (btn) btn.classList.toggle('active', on);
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
        if (st.playlist.length < 2) return;
        const nextIdx = (st.playlistIndex - 1 + st.playlist.length) % st.playlist.length;
        const item = st.playlist[nextIdx];
        this.openStudioForSong(item.songId, item.overrideKey, st.playlist, nextIdx, { preservePersonal: true });
    },

    studioNextSong: function() {
        const st = this._studio;
        if (st.playlist.length < 2) return;
        const nextIdx = (st.playlistIndex + 1) % st.playlist.length;
        const item = st.playlist[nextIdx];
        this.openStudioForSong(item.songId, item.overrideKey, st.playlist, nextIdx, { preservePersonal: true });
    },

    closeStudio: function() {
        this.stopAutoScroll();
        this.closeChordDiagramPopover();
        this.closeToolsDrawer();
        this.releaseWakeLock();
        if (this._live.mode === 'follower') {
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
