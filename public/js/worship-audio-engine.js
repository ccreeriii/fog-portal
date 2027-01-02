// ==============================================================================
// FOG WORSHIP HUB V2.7 — 8-TRACK REAL-TIME AUDIO, OFFLINE VAULT & REGIONS ENGINE
// Supports Single MP3 + 8-Track Stage Mixer (6 Musical Stems + Click + MD Cue),
// Separate Pitch Bus vs. Pitch-Bypass Utility Bus, Unified 8-Track Mute & Solo,
// Pitch Shift (-6..+6), Tempo (0.75x..1.15x), A-B Loop, Quantized Audio Regions
// (Arm-vs-Jump + 40ms anti-click micro-crossfade), Dedicated Offline Audio Vault
// (Cache-First Playback + Offline HTML5 Fallback), Sequential iOS-Safe Decoding,
// In-Memory Track Cache, Race-Safe Load Token, Offline Cue Tones, Metronome,
// & Lyrics-Only Silent Timer.
// ==============================================================================

window.WorshipAudioEngine = (function() {
    const WORSHIP_OFFLINE_AUDIO_CACHE = 'fog-worship-audio-offline-v1';
    const CUE_MIX_STORAGE_KEY = 'fog_worship_cue_mix_v1';
    const CLICK_MIX_STORAGE_KEY = 'fog_worship_click_mix_v1';
    const REGION_LOOKAHEAD_SEC = 0.25;
    const CROSSFADE_HALF_SEC = 0.02; // 20ms down + 20ms up = ~40ms micro-crossfade
    const VALID_REGION_MODES = new Set(['continue', 'repeat_once', 'repeat', 'skip', 'pause']);
    const MUSICAL_STEM_ORDER = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other'];
    const UTILITY_TRACK_ORDER = ['click', 'cues'];
    const TRACK_ORDER = ['vocals', 'drums', 'bass', 'guitar', 'piano', 'other', 'click', 'cues'];
    const UTILITY_SLOTS = new Set(['click', 'cues']);

    let ctx = null;
    let workletLoaded = false;
    let pitchNode = null;
    let masterGain = null;
    let mixBus = null;
    let utilityBus = null;

    // Decoded AudioBuffers keyed by track slot:
    // { main?, vocals?, drums?, bass?, guitar?, piano?, other?, click?, cues? }
    let buffers = {};
    let activeSources = {};
    let stemGains = {};
    let mode = 'none'; // 'single' | 'stems' | 'html5' | 'silent' | 'none'

    // Race-safe load token, AbortController, decoded track cache & HTML5 streaming fallback
    let _loadToken = 0;
    let _abortController = null;
    let _loadedSignature = '';
    let _loadedSongId = null;
    let _loadedFromOfflineCache = false;
    let _htmlAudio = null;
    let _htmlAudioUrl = '';
    let _htmlAudioObjectUrl = '';
    let _lastFailedTracks = [];
    let _lastLoadError = '';

    const stemState = {
        vocals: { volume: 1.0, muted: false, solo: false },
        drums:  { volume: 1.0, muted: false, solo: false },
        bass:   { volume: 1.0, muted: false, solo: false },
        guitar: { volume: 1.0, muted: false, solo: false },
        piano:  { volume: 1.0, muted: false, solo: false },
        other:  { volume: 1.0, muted: false, solo: false },
        click:  { volume: 0.85, muted: false, solo: false },
        cues:   { volume: 0.85, muted: false, solo: false },
        main:   { volume: 1.0, muted: false, solo: false }
    };

    function restoreUtilityMix(storageKey, slot) {
        try {
            const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(storageKey) : null;
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object') return;
            if (Number.isFinite(Number(parsed.volume))) {
                stemState[slot].volume = Math.max(0, Math.min(1.25, Number(parsed.volume)));
            }
            if (typeof parsed.muted === 'boolean') stemState[slot].muted = parsed.muted;
        } catch (_) {}
    }

    // Restore saved local Click & MD Cue volume/mute preferences
    restoreUtilityMix(CLICK_MIX_STORAGE_KEY, 'click');
    restoreUtilityMix(CUE_MIX_STORAGE_KEY, 'cues');

    let duration = 0;
    let offsetSec = 0;
    let startCtxTime = 0;
    let silentStartPerf = 0;
    let isPlaying = false;
    let semitones = 0;
    let tempo = 1.0;
    let loopEnabled = false;
    let loopStart = 0;
    let loopEnd = 0;
    let rafId = null;

    // Quantized Audio Regions state (Arm-vs-Jump)
    let regions = [];
    let activeRegionIdx = -1;
    let armedRegionIdx = -1;
    let repeatOnceConsumed = new Set();
    let lastTransitionStamp = 0;

    // Metronome state
    let metroTimer = null;
    let metroRunning = false;
    let metroBeat = 0;
    let metroBpm = 72;
    let metroBeatsPerBar = 4;

    let callbacks = {
        onTimeUpdate: null,
        onStateChange: null,
        onEnded: null,
        onLoadProgress: null,
        onRegionChange: null,
        onRegionTransition: null
    };

    function normalizeSlot(slot) {
        const s = String(slot || '').trim().toLowerCase();
        if (s === 'cue') return 'cues';
        return s;
    }

    function isUtilitySlot(slot) {
        return UTILITY_SLOTS.has(normalizeSlot(slot));
    }

    function getTrackOrder() {
        return TRACK_ORDER.slice();
    }

    function getTrackBus(slot) {
        return isUtilitySlot(slot) ? 'utility' : 'pitch';
    }

    function persistUtilityMix(slot) {
        try {
            if (typeof localStorage === 'undefined') return;
            if (!slot || slot === 'cues') {
                localStorage.setItem(CUE_MIX_STORAGE_KEY, JSON.stringify({
                    volume: stemState.cues.volume,
                    muted: stemState.cues.muted
                }));
            }
            if (!slot || slot === 'click') {
                localStorage.setItem(CLICK_MIX_STORAGE_KEY, JSON.stringify({
                    volume: stemState.click.volume,
                    muted: stemState.click.muted
                }));
            }
        } catch (_) {}
    }

    function nowPerfMs() {
        return (typeof performance !== 'undefined' && typeof performance.now === 'function')
            ? performance.now()
            : Date.now();
    }

    async function ensureContext() {
        if (!ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            ctx = new AudioCtx();
            mixBus = ctx.createGain();
            utilityBus = ctx.createGain();
            masterGain = ctx.createGain();
            masterGain.connect(ctx.destination);
            // Utility tracks (Click & MD Voice Cues) bypass pitchNode completely
            utilityBus.connect(masterGain);

            if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
                try {
                    await ctx.audioWorklet.addModule('/js/worship-pitch-worklet.js?v=257');
                    workletLoaded = true;
                    pitchNode = new AudioWorkletNode(ctx, 'worship-pitch-shifter', {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        outputChannelCount: [2]
                    });
                    mixBus.connect(pitchNode);
                    pitchNode.connect(masterGain);
                } catch (err) {
                    console.warn('[WorshipAudio] AudioWorklet fallback to ScriptProcessor:', err.message);
                    attachFallbackPitchNode();
                }
            } else {
                attachFallbackPitchNode();
            }
        }
        if (ctx && ctx.state === 'suspended') {
            await ctx.resume();
        }
        applyPitchFactor();
        return ctx;
    }

    function attachFallbackPitchNode() {
        const bufLen = 8192;
        const mask = bufLen - 1;
        const winSize = 2048;
        const ring = [new Float32Array(bufLen), new Float32Array(bufLen)];
        let writeIdx = 0;
        let phase = 0;

        const sp = ctx.createScriptProcessor(2048, 2, 2);
        sp._pitchFactor = 1.0;

        const readInterp = (buf, delay) => {
            let pos = writeIdx - delay;
            while (pos < 0) pos += bufLen;
            const i0 = Math.floor(pos) & mask;
            const i1 = (i0 + 1) & mask;
            const frac = pos - Math.floor(pos);
            return buf[i0] + frac * (buf[i1] - buf[i0]);
        };

        sp.onaudioprocess = (e) => {
            const pf = sp._pitchFactor || 1.0;
            const bypass = Math.abs(pf - 1.0) < 0.0005;
            const inL = e.inputBuffer.getChannelData(0);
            const inR = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : inL;
            const outL = e.outputBuffer.getChannelData(0);
            const outR = e.outputBuffer.getChannelData(1);
            const step = (1.0 - pf) / winSize;

            for (let i = 0; i < inL.length; i++) {
                ring[0][writeIdx] = inL[i];
                ring[1][writeIdx] = inR[i];
                if (bypass) {
                    outL[i] = inL[i];
                    outR[i] = inR[i];
                } else {
                    const p1 = phase;
                    let p2 = p1 + 0.5;
                    if (p2 >= 1.0) p2 -= 1.0;
                    const d1 = p1 * winSize + 4;
                    const d2 = p2 * winSize + 4;
                    const w1 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p1));
                    const w2 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p2));
                    outL[i] = readInterp(ring[0], d1) * w1 + readInterp(ring[0], d2) * w2;
                    outR[i] = readInterp(ring[1], d1) * w1 + readInterp(ring[1], d2) * w2;
                    phase += step;
                    if (phase < 0.0) phase += 1.0;
                    if (phase >= 1.0) phase -= 1.0;
                }
                writeIdx = (writeIdx + 1) & mask;
            }
        };

        pitchNode = sp;
        mixBus.connect(pitchNode);
        pitchNode.connect(masterGain);
    }

    function applyPitchFactor() {
        if (!pitchNode) return;
        const targetPitch = Math.pow(2, semitones / 12) / tempo;
        const clamped = Math.max(0.5, Math.min(2.0, targetPitch));
        if (workletLoaded && pitchNode.parameters) {
            pitchNode.parameters.get('pitchFactor').setValueAtTime(clamped, ctx.currentTime);
        } else {
            pitchNode._pitchFactor = clamped;
        }
    }

    function hasAnySolo() {
        if (stemState.main && stemState.main.solo) return true;
        return TRACK_ORDER.some((k) => Boolean(stemState[k] && stemState[k].solo));
    }

    function isTrackAudible(slot) {
        const key = normalizeSlot(slot);
        const st = stemState[key];
        if (!st) return false;
        if (st.muted) return false;
        if (Number(st.volume) <= 0.0001) return false;
        if (hasAnySolo() && !st.solo) return false;
        return true;
    }

    function getTrackEffectiveGain(slot) {
        const key = normalizeSlot(slot);
        const st = stemState[key];
        if (!st) return 0;
        if (!isTrackAudible(key)) return 0;
        return Math.max(0, Math.min(1.25, Number(st.volume) || 0));
    }

    function updateStemGains() {
        Object.keys(stemGains).forEach((slot) => {
            const g = stemGains[slot];
            if (!g || !g.gain) return;
            const gainVal = getTrackEffectiveGain(slot);
            if (typeof g.gain.setTargetAtTime === 'function') {
                g.gain.setTargetAtTime(gainVal, ctx ? ctx.currentTime : 0, 0.015);
            } else {
                g.gain.value = gainVal;
            }
        });
        if (mode === 'html5' && _htmlAudio) {
            const mainGain = getTrackEffectiveGain('main');
            try {
                _htmlAudio.muted = mainGain <= 0.0001;
                _htmlAudio.volume = Math.max(0, Math.min(1, mainGain));
            } catch (_) {}
        }
    }

    function getClickGain() {
        return getTrackEffectiveGain('click');
    }

    function getCueGain() {
        return getTrackEffectiveGain('cues');
    }

    async function playCueTone(kind) {
        const gain = getCueGain();
        if (gain <= 0.005) return false;
        try {
            const audioCtx = await ensureContext();
            if (!audioCtx) return false;
            const now = audioCtx.currentTime;
            const osc = audioCtx.createOscillator();
            const g = audioCtx.createGain();
            osc.type = 'sine';
            const baseVol = Math.min(0.28, 0.18 * gain);

            if (kind === 'arm') {
                osc.frequency.setValueAtTime(523.25, now);
                osc.frequency.setValueAtTime(659.25, now + 0.075);
                g.gain.setValueAtTime(0.001, now);
                g.gain.linearRampToValueAtTime(baseVol, now + 0.012);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
                osc.connect(g);
                g.connect(audioCtx.destination);
                osc.start(now);
                osc.stop(now + 0.19);
            } else if (kind === 'transition') {
                osc.frequency.setValueAtTime(659.25, now);
                osc.frequency.setValueAtTime(783.99, now + 0.055);
                g.gain.setValueAtTime(0.001, now);
                g.gain.linearRampToValueAtTime(baseVol, now + 0.01);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
                osc.connect(g);
                g.connect(audioCtx.destination);
                osc.start(now);
                osc.stop(now + 0.15);
            } else {
                osc.frequency.setValueAtTime(440, now);
                osc.frequency.setValueAtTime(554.37, now + 0.07);
                g.gain.setValueAtTime(0.001, now);
                g.gain.linearRampToValueAtTime(baseVol, now + 0.012);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
                osc.connect(g);
                g.connect(audioCtx.destination);
                osc.start(now);
                osc.stop(now + 0.19);
            }
            return true;
        } catch (_) {
            return false;
        }
    }

    function teardownHtmlAudio() {
        if (_htmlAudio) {
            try {
                _htmlAudio.onended = null;
                _htmlAudio.onerror = null;
                _htmlAudio.pause();
                _htmlAudio.removeAttribute && _htmlAudio.removeAttribute('src');
                _htmlAudio.src = '';
                if (typeof _htmlAudio.load === 'function') _htmlAudio.load();
            } catch (_) {}
            _htmlAudio = null;
            _htmlAudioUrl = '';
        }
        if (_htmlAudioObjectUrl) {
            try {
                if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
                    URL.revokeObjectURL(_htmlAudioObjectUrl);
                }
            } catch (_) {}
            _htmlAudioObjectUrl = '';
        }
    }

    function teardownSources() {
        Object.keys(activeSources).forEach((k) => {
            try {
                activeSources[k].onended = null;
                activeSources[k].stop();
                activeSources[k].disconnect();
            } catch (_) {}
        });
        activeSources = {};
        Object.keys(stemGains).forEach((k) => {
            try { stemGains[k].disconnect(); } catch (_) {}
        });
        stemGains = {};
        if (rafId) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
            else clearTimeout(rafId);
            rafId = null;
        }
    }

    function scheduleTick() {
        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(tick);
        } else {
            rafId = setTimeout(tick, 33);
        }
    }

    function getCurrentTime() {
        if (mode === 'html5' && _htmlAudio) {
            const t = Number(_htmlAudio.currentTime);
            const safeT = Number.isFinite(t) ? t : offsetSec;
            return duration > 0 ? Math.min(safeT, duration) : safeT;
        }
        if (!isPlaying) return Math.min(offsetSec, duration);
        if (mode === 'silent') {
            const elapsed = ((nowPerfMs() - silentStartPerf) / 1000) * tempo;
            return Math.min(offsetSec + elapsed, duration);
        }
        if (!ctx) return Math.min(offsetSec, duration);
        const elapsed = (ctx.currentTime - startCtxTime) * tempo;
        return Math.min(offsetSec + elapsed, duration);
    }

    function findRegionAtTime(sec) {
        if (!regions.length) return -1;
        for (let i = 0; i < regions.length; i++) {
            const r = regions[i];
            if (sec >= r.start - 0.05 && sec < r.end) return i;
        }
        return -1;
    }

    function findNextNonSkipRegion(fromIdx) {
        for (let i = fromIdx; i < regions.length; i++) {
            if (regions[i].mode !== 'skip') return i;
        }
        return -1;
    }

    function notifyRegionChange(extra) {
        if (callbacks.onRegionChange) {
            callbacks.onRegionChange({
                regions: regions.map((r) => ({ ...r })),
                activeRegionIdx,
                armedRegionIdx,
                activeRegion: activeRegionIdx >= 0 ? regions[activeRegionIdx] : null,
                armedRegion: armedRegionIdx >= 0 ? regions[armedRegionIdx] : null,
                ...(extra || {})
            });
        }
    }

    async function crossfadeSeek(targetSec, transitionMeta) {
        const clamped = Math.max(0, Math.min(Number(targetSec) || 0, duration));
        lastTransitionStamp = nowPerfMs();

        if (mode === 'silent') {
            offsetSec = clamped;
            silentStartPerf = nowPerfMs();
            const newIdx = findRegionAtTime(clamped);
            if (newIdx !== activeRegionIdx) {
                activeRegionIdx = newIdx;
                notifyRegionChange(transitionMeta);
            }
            if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(clamped, duration);
            if (transitionMeta && callbacks.onRegionTransition) callbacks.onRegionTransition(transitionMeta);
            return;
        }

        if (mode === 'html5' && _htmlAudio) {
            offsetSec = clamped;
            try { _htmlAudio.currentTime = clamped; } catch (_) {}
            const newIdx = findRegionAtTime(clamped);
            if (newIdx !== activeRegionIdx) {
                activeRegionIdx = newIdx;
                notifyRegionChange(transitionMeta);
            }
            if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(clamped, duration);
            if (transitionMeta && callbacks.onRegionTransition) callbacks.onRegionTransition(transitionMeta);
            return;
        }

        if (!isPlaying || !ctx || !masterGain) {
            await seek(clamped);
            return;
        }

        // Smooth anti-click Web Audio micro-crossfade (~40ms total)
        const now = ctx.currentTime;
        const fadeDownEnd = now + CROSSFADE_HALF_SEC;
        try {
            masterGain.gain.cancelScheduledValues(now);
            masterGain.gain.setValueAtTime(Math.max(0.001, masterGain.gain.value), now);
            masterGain.gain.linearRampToValueAtTime(0.001, fadeDownEnd);
        } catch (_) {}

        const prevSources = activeSources;
        const prevGains = stemGains;
        activeSources = {};
        stemGains = {};

        const startAt = fadeDownEnd + 0.004;
        startCtxTime = startAt;
        offsetSec = clamped;

        Object.keys(buffers).forEach((slot) => {
            const src = ctx.createBufferSource();
            src.buffer = buffers[slot];
            src.playbackRate.value = tempo;

            const gain = ctx.createGain();
            const targetBus = isUtilitySlot(slot) ? utilityBus : mixBus;
            src.connect(gain);
            gain.connect(targetBus);

            activeSources[slot] = src;
            stemGains[slot] = gain;
            src.start(startAt, clamped);
        });

        updateStemGains();
        applyPitchFactor();

        try {
            masterGain.gain.setValueAtTime(0.001, startAt);
            masterGain.gain.linearRampToValueAtTime(1.0, startAt + CROSSFADE_HALF_SEC);
        } catch (_) {}

        setTimeout(() => {
            Object.keys(prevSources).forEach((k) => {
                try {
                    prevSources[k].onended = null;
                    prevSources[k].stop();
                    prevSources[k].disconnect();
                } catch (_) {}
            });
            Object.keys(prevGains).forEach((k) => {
                try { prevGains[k].disconnect(); } catch (_) {}
            });
        }, 60);

        const newIdx = findRegionAtTime(clamped);
        activeRegionIdx = newIdx;
        notifyRegionChange(transitionMeta);
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(clamped, duration);
        if (transitionMeta && callbacks.onRegionTransition) callbacks.onRegionTransition(transitionMeta);
    }

    function evaluateRegionPlayback(nowSec) {
        if (!regions.length) return false;
        const cooldown = (nowPerfMs() - lastTransitionStamp) < 350;
        const curIdx = findRegionAtTime(nowSec);

        if (curIdx !== activeRegionIdx) {
            // Auto-skip if entering a 'skip' region (when not explicitly targeted)
            if (!cooldown && curIdx >= 0 && regions[curIdx].mode === 'skip' && armedRegionIdx !== curIdx) {
                const nextIdx = findNextNonSkipRegion(curIdx + 1);
                if (nextIdx >= 0) {
                    crossfadeSeek(regions[nextIdx].start, { reason: 'skip', fromIdx: curIdx, toIdx: nextIdx });
                    return true;
                }
            }
            activeRegionIdx = curIdx;
            notifyRegionChange();
        }

        if (cooldown || curIdx < 0) return false;
        const curRegion = regions[curIdx];
        const span = curRegion.end - curRegion.start;
        if (span < 0.45) return false;

        // Quantized boundary lookahead (~0.25s before current region ends)
        if (nowSec >= curRegion.end - REGION_LOOKAHEAD_SEC) {
            // 1. Armed section takes highest priority
            if (armedRegionIdx >= 0 && regions[armedRegionIdx]) {
                const targetIdx = armedRegionIdx;
                const target = regions[targetIdx];
                armedRegionIdx = -1;
                repeatOnceConsumed.delete(targetIdx);
                crossfadeSeek(target.start, { reason: 'armed', fromIdx: curIdx, toIdx: targetIdx, target });
                return true;
            }
            // 2. Continuous repeat mode
            if (curRegion.mode === 'repeat') {
                crossfadeSeek(curRegion.start, { reason: 'repeat', fromIdx: curIdx, toIdx: curIdx, target: curRegion });
                return true;
            }
            // 3. Repeat once mode
            if (curRegion.mode === 'repeat_once' && !repeatOnceConsumed.has(curIdx)) {
                repeatOnceConsumed.add(curIdx);
                crossfadeSeek(curRegion.start, { reason: 'repeat_once', fromIdx: curIdx, toIdx: curIdx, target: curRegion });
                return true;
            }
            // 4. Pause at end of section
            if (curRegion.mode === 'pause') {
                pause();
                offsetSec = Math.min(curRegion.end, duration);
                notifyRegionChange({ reason: 'pause', fromIdx: curIdx });
                return true;
            }
            // 5. Look ahead to skip next region if marked 'skip'
            if (curIdx + 1 < regions.length && regions[curIdx + 1].mode === 'skip') {
                const nextIdx = findNextNonSkipRegion(curIdx + 2);
                if (nextIdx >= 0) {
                    crossfadeSeek(regions[nextIdx].start, { reason: 'skip', fromIdx: curIdx, toIdx: nextIdx, target: regions[nextIdx] });
                    return true;
                }
            }
        }
        return false;
    }

    function tick() {
        if (!isPlaying) return;
        const now = getCurrentTime();
        if (loopEnabled && loopEnd > loopStart + 0.3 && now >= loopEnd) {
            crossfadeSeek(loopStart);
            scheduleTick();
            return;
        }
        if (evaluateRegionPlayback(now)) {
            if (isPlaying) scheduleTick();
            return;
        }
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(now, duration);
        if (now >= duration - 0.05 && duration > 0) {
            isPlaying = false;
            offsetSec = 0;
            armedRegionIdx = -1;
            repeatOnceConsumed.clear();
            teardownSources();
            notifyState();
            notifyRegionChange();
            if (callbacks.onEnded) callbacks.onEnded();
            return;
        }
        scheduleTick();
    }

    function notifyState() {
        if (callbacks.onStateChange) {
            callbacks.onStateChange({
                isPlaying,
                mode,
                duration,
                currentTime: getCurrentTime(),
                semitones,
                tempo,
                loopEnabled,
                loopStart,
                loopEnd,
                availableStems: TRACK_ORDER.filter((k) => Boolean(buffers[k])),
                loadedTracks: mode === 'html5' ? ['main'] : Object.keys(buffers),
                hasMainTrack: Boolean(buffers.main) || mode === 'html5',
                hasClickAudio: Boolean(buffers.click),
                hasCueAudio: Boolean(buffers.cues),
                html5Fallback: mode === 'html5',
                loadedFromOfflineCache: _loadedFromOfflineCache,
                failedTracks: _lastFailedTracks.slice(),
                lastLoadError: _lastLoadError,
                anySolo: hasAnySolo(),
                trackOrder: TRACK_ORDER.slice(),
                stemState: JSON.parse(JSON.stringify(stemState)),
                metroRunning,
                activeRegionIdx,
                armedRegionIdx,
                regionsCount: regions.length
            });
        }
    }

    function waitMs(ms) {
        return new Promise((resolve) => {
            const t = setTimeout(resolve, ms);
            if (t && typeof t.unref === 'function') t.unref();
        });
    }

    function hasCacheStorage() {
        return typeof caches !== 'undefined' && Boolean(caches) && typeof caches.open === 'function';
    }

    function normalizeMediaCacheUrl(url) {
        const raw = String(url || '').trim();
        if (!raw) return '';
        if (raw.startsWith('/api/worship/v2/media/')) {
            return raw;
        }
        if (raw.startsWith('api/worship/v2/media/')) {
            return '/' + raw;
        }
        try {
            const base = (typeof location !== 'undefined' && location && location.origin && location.origin !== 'null')
                ? location.origin
                : 'https://portal.local';
            const parsed = new URL(raw, base);
            if (parsed.pathname && parsed.pathname.startsWith('/api/worship/v2/media/')) {
                return parsed.pathname + (parsed.search || '');
            }
            if (/^https?:\/\//i.test(raw)) {
                return parsed.href;
            }
            return parsed.pathname + (parsed.search || '');
        } catch (_) {
            return raw;
        }
    }

    async function getCachedAudioResponse(url) {
        if (!hasCacheStorage()) return null;
        const key = normalizeMediaCacheUrl(url);
        if (!key) return null;
        try {
            const cache = await caches.open(WORSHIP_OFFLINE_AUDIO_CACHE);
            let hit = await cache.match(key);
            if (!hit && url && url !== key) {
                hit = await cache.match(url);
            }
            return hit || null;
        } catch (_) {
            return null;
        }
    }

    async function cacheAudioUrl(url, opts) {
        const o = opts || {};
        const key = normalizeMediaCacheUrl(url);
        if (!key) return { ok: false, bytes: 0, url: '', error: 'Invalid audio URL.' };
        if (!hasCacheStorage()) {
            return { ok: false, bytes: 0, url: key, error: 'Offline audio storage is unavailable in this browser.' };
        }
        try {
            const fetchOpts = { credentials: 'same-origin', cache: 'no-store' };
            if (o.signal) fetchOpts.signal = o.signal;
            const res = await fetch(key, fetchOpts);
            if (!res || !res.ok) {
                return { ok: false, bytes: 0, url: key, error: `HTTP ${res ? res.status : 0}` };
            }

            let bytes = 0;
            try {
                if (res.headers && typeof res.headers.get === 'function') {
                    const cl = parseInt(res.headers.get('content-length') || '0', 10);
                    if (Number.isFinite(cl) && cl > 0) bytes = cl;
                }
            } catch (_) {}

            const toStore = (typeof res.clone === 'function') ? res.clone() : res;
            const cache = await caches.open(WORSHIP_OFFLINE_AUDIO_CACHE);
            await cache.put(key, toStore);

            if (bytes <= 0) {
                try {
                    if (typeof res.blob === 'function') {
                        const b = await res.blob();
                        if (b && Number.isFinite(b.size)) bytes = b.size;
                    } else if (typeof res.arrayBuffer === 'function') {
                        const ab = await res.arrayBuffer();
                        if (ab && Number.isFinite(ab.byteLength)) bytes = ab.byteLength;
                    }
                } catch (_) {}
            }

            return { ok: true, bytes: Math.max(0, Number(bytes) || 0), url: key };
        } catch (err) {
            if (err && err.name === 'AbortError') {
                return { ok: false, aborted: true, bytes: 0, url: key, error: 'Download cancelled.' };
            }
            return { ok: false, bytes: 0, url: key, error: (err && err.message) || 'Download failed.' };
        }
    }

    async function deleteCachedAudioUrls(urls) {
        if (!hasCacheStorage()) return { ok: false, deletedCount: 0, deletedUrls: [] };
        const list = Array.isArray(urls) ? urls : [];
        const unique = Array.from(new Set(list.map((u) => normalizeMediaCacheUrl(u)).filter(Boolean)));
        if (unique.length === 0) return { ok: true, deletedCount: 0, deletedUrls: [] };
        try {
            const cache = await caches.open(WORSHIP_OFFLINE_AUDIO_CACHE);
            const deletedUrls = [];
            for (let i = 0; i < unique.length; i++) {
                const key = unique[i];
                const removed = await cache.delete(key);
                if (removed) deletedUrls.push(key);
            }
            return { ok: true, deletedCount: deletedUrls.length, deletedUrls };
        } catch (err) {
            return { ok: false, deletedCount: 0, deletedUrls: [], error: (err && err.message) || 'Delete failed' };
        }
    }

    async function clearAllOfflineAudioCache() {
        if (!hasCacheStorage()) return { ok: false, deleted: false };
        try {
            const deleted = await caches.delete(WORSHIP_OFFLINE_AUDIO_CACHE);
            return { ok: true, deleted: Boolean(deleted) };
        } catch (err) {
            return { ok: false, deleted: false, error: (err && err.message) || 'Clear failed' };
        }
    }

    async function getOfflineAudioCacheStats() {
        if (!hasCacheStorage()) {
            return { supported: false, cacheName: WORSHIP_OFFLINE_AUDIO_CACHE, count: 0, urls: [], totalBytes: 0 };
        }
        try {
            const cache = await caches.open(WORSHIP_OFFLINE_AUDIO_CACHE);
            const reqs = await cache.keys();
            const urls = [];
            let totalBytes = 0;
            for (let i = 0; i < reqs.length; i++) {
                const rawUrl = typeof reqs[i] === 'string' ? reqs[i] : (reqs[i] && reqs[i].url ? reqs[i].url : '');
                const norm = normalizeMediaCacheUrl(rawUrl);
                if (norm) urls.push(norm);
                try {
                    const hit = await cache.match(reqs[i]);
                    if (hit) {
                        let b = 0;
                        if (hit.headers && typeof hit.headers.get === 'function') {
                            const cl = parseInt(hit.headers.get('content-length') || '0', 10);
                            if (Number.isFinite(cl) && cl > 0) b = cl;
                        }
                        if (b <= 0 && typeof hit.clone === 'function') {
                            const c = hit.clone();
                            if (typeof c.blob === 'function') {
                                const blob = await c.blob();
                                if (blob && Number.isFinite(blob.size)) b = blob.size;
                            } else if (typeof c.arrayBuffer === 'function') {
                                const ab = await c.arrayBuffer();
                                if (ab && Number.isFinite(ab.byteLength)) b = ab.byteLength;
                            }
                        }
                        totalBytes += b;
                    }
                } catch (_) {}
            }
            return { supported: true, cacheName: WORSHIP_OFFLINE_AUDIO_CACHE, count: urls.length, urls, totalBytes };
        } catch (_) {
            return { supported: true, cacheName: WORSHIP_OFFLINE_AUDIO_CACHE, count: 0, urls: [], totalBytes: 0 };
        }
    }

    async function fetchTrackArrayBuffer(url, signal) {
        // Cache-first lookup in dedicated persistent Worship Offline Audio Vault (0 network calls!)
        const cachedRes = await getCachedAudioResponse(url);
        if (cachedRes) {
            const reader = (typeof cachedRes.clone === 'function') ? cachedRes.clone() : cachedRes;
            const arr = await reader.arrayBuffer();
            return { arrayBuffer: arr, fromOfflineCache: true };
        }
        const fetchOpts = { credentials: 'same-origin', cache: 'no-store' };
        if (signal) fetchOpts.signal = signal;
        const res = await fetch(url, fetchOpts);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arr = await res.arrayBuffer();
        return { arrayBuffer: arr, fromOfflineCache: false };
    }

    async function fetchAndDecodeOnce(url, signal) {
        const fetched = await fetchTrackArrayBuffer(url, signal);
        const decoded = await ctx.decodeAudioData(fetched.arrayBuffer);
        return { buffer: decoded, fromOfflineCache: fetched.fromOfflineCache };
    }

    async function fetchAndDecode(url, signal, myToken) {
        try {
            return await fetchAndDecodeOnce(url, signal);
        } catch (firstErr) {
            if ((firstErr && firstErr.name === 'AbortError') || (myToken !== undefined && myToken !== _loadToken)) {
                throw firstErr;
            }
            // Retry once after 350ms to recover from transient mobile/iOS Safari network hiccups
            await waitMs(350);
            if (myToken !== undefined && myToken !== _loadToken) {
                const abortErr = new Error('Stale load cancelled');
                abortErr.name = 'AbortError';
                throw abortErr;
            }
            return await fetchAndDecodeOnce(url, signal);
        }
    }

    async function tryLoadHtml5Fallback(url, myToken) {
        let objectUrl = '';
        let fromOfflineCache = false;
        let sourceUrl = url;
        try {
            const cachedRes = await getCachedAudioResponse(url);
            if (cachedRes && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
                const reader = (typeof cachedRes.clone === 'function') ? cachedRes.clone() : cachedRes;
                if (typeof reader.blob === 'function') {
                    const blob = await reader.blob();
                    if (blob) {
                        objectUrl = URL.createObjectURL(blob);
                        sourceUrl = objectUrl;
                        fromOfflineCache = true;
                    }
                }
            }
        } catch (_) {}

        return new Promise((resolve) => {
            const revokePending = () => {
                if (!objectUrl) return;
                try {
                    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
                        URL.revokeObjectURL(objectUrl);
                    }
                } catch (_) {}
                objectUrl = '';
            };

            let el = null;
            try {
                if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
                    el = document.createElement('audio');
                } else if (typeof Audio !== 'undefined') {
                    el = new Audio();
                }
            } catch (_) {
                el = null;
            }
            if (!el) {
                revokePending();
                return resolve({ ok: false, error: 'HTML5 Audio unavailable' });
            }

            let settled = false;
            const finish = (result) => {
                if (settled) return;
                settled = true;
                clearTimeout(timeoutId);
                try {
                    el.onloadedmetadata = null;
                    el.oncanplay = null;
                    el.onerror = null;
                } catch (_) {}
                if (!result || !result.ok) revokePending();
                resolve(result);
            };

            const timeoutId = setTimeout(() => {
                if (myToken !== _loadToken) return finish({ ok: false, stale: true });
                const dur = Number(el.duration);
                if (Number.isFinite(dur) && dur > 0) {
                    return finish({ ok: true, el, duration: dur, objectUrl, fromOfflineCache });
                }
                finish({ ok: false, error: 'Audio stream load timed out' });
            }, 6000);
            if (timeoutId && typeof timeoutId.unref === 'function') timeoutId.unref();

            el.controls = false;
            el.preload = 'auto';
            if (!fromOfflineCache) {
                try { el.crossOrigin = 'use-credentials'; } catch (_) {}
            }

            const onReady = () => {
                if (myToken !== _loadToken) return finish({ ok: false, stale: true });
                const dur = Number(el.duration);
                finish({ ok: true, el, duration: (Number.isFinite(dur) && dur > 0) ? dur : 240, objectUrl, fromOfflineCache });
            };
            el.onloadedmetadata = onReady;
            el.oncanplay = onReady;
            el.onerror = () => {
                if (myToken !== _loadToken) return finish({ ok: false, stale: true });
                finish({ ok: false, error: 'HTML5 audio playback failed' });
            };

            el.src = sourceUrl;
            try { if (typeof el.load === 'function') el.load(); } catch (_) {}
        });
    }

    function buildTrackSignature(normalizedMap, songId) {
        const sortedEntries = Object.keys(normalizedMap).sort().map((k) => [k, normalizedMap[k]]);
        return JSON.stringify({
            songId: (songId !== undefined && songId !== null) ? Number(songId) || String(songId) : null,
            tracks: sortedEntries
        });
    }

    async function loadTracks(trackMap, opts) {
        const loadOpts = opts || {};
        // Normalize keys (map 'cue' -> 'cues') and filter non-empty URLs
        const normalizedMap = {};
        Object.entries(trackMap || {}).forEach(([rawKey, url]) => {
            if (!url) return;
            const key = normalizeSlot(rawKey);
            if (key === 'main' || TRACK_ORDER.includes(key)) {
                normalizedMap[key] = url;
            }
        });

        const songId = loadOpts.songId !== undefined ? loadOpts.songId : null;
        const signature = buildTrackSignature(normalizedMap, songId);

        // Reuse already-decoded buffers when loading the exact same song tracks (zero re-fetch / re-decode)
        if (!loadOpts.forceReload && signature && signature === _loadedSignature) {
            if ((mode === 'stems' || mode === 'single') && Object.keys(buffers).length > 0) {
                if (!loadOpts.keepPlayback) stop();
                notifyState();
                return {
                    ok: true,
                    cached: true,
                    mode,
                    duration,
                    stems: Object.keys(buffers),
                    musicalStems: MUSICAL_STEM_ORDER.filter((k) => Boolean(buffers[k])),
                    utilityTracks: UTILITY_TRACK_ORDER.filter((k) => Boolean(buffers[k])),
                    hasMain: Boolean(buffers.main),
                    loadedFromOfflineCache: _loadedFromOfflineCache,
                    failedTracks: _lastFailedTracks.slice(),
                    partial: _lastFailedTracks.length > 0
                };
            }
            if (mode === 'html5' && _htmlAudio) {
                if (!loadOpts.keepPlayback) stop();
                notifyState();
                return {
                    ok: true,
                    cached: true,
                    mode: 'html5',
                    duration,
                    stems: ['main'],
                    musicalStems: [],
                    utilityTracks: [],
                    hasMain: true,
                    html5Fallback: true,
                    loadedFromOfflineCache: _loadedFromOfflineCache,
                    failedTracks: [],
                    partial: false
                };
            }
        }

        // Advance race-safe load token & abort any superseded fetch
        const myToken = ++_loadToken;
        if (_abortController) {
            try { _abortController.abort(); } catch (_) {}
            _abortController = null;
        }
        const controller = (typeof AbortController !== 'undefined') ? new AbortController() : null;
        _abortController = controller;
        const signal = controller ? controller.signal : undefined;

        // Cleanly release previous song's decoded AudioBuffers & HTML5 element so mobile RAM never leaks
        stop();
        teardownHtmlAudio();
        buffers = {};
        _loadedSignature = '';
        _loadedSongId = songId;
        _loadedFromOfflineCache = false;
        _lastFailedTracks = [];
        _lastLoadError = '';
        duration = 0;
        offsetSec = 0;
        loopEnabled = false;
        loopStart = 0;
        loopEnd = 0;
        activeRegionIdx = -1;
        armedRegionIdx = -1;
        repeatOnceConsumed.clear();

        await ensureContext();
        if (myToken !== _loadToken) {
            return { ok: false, stale: true, aborted: true };
        }

        const musicalEntries = MUSICAL_STEM_ORDER
            .filter((k) => Boolean(normalizedMap[k]))
            .map((k) => [k, normalizedMap[k]]);
        const utilityEntries = UTILITY_TRACK_ORDER
            .filter((k) => Boolean(normalizedMap[k]))
            .map((k) => [k, normalizedMap[k]]);
        const mainEntry = normalizedMap.main ? ['main', normalizedMap.main] : null;

        let toLoad = [];
        let targetMode = 'none';
        if (musicalEntries.length > 0) {
            toLoad = [...musicalEntries, ...utilityEntries];
            targetMode = 'stems';
            if (stemState.main) stemState.main.solo = false;
        } else if (mainEntry) {
            toLoad = [mainEntry, ...utilityEntries];
            targetMode = 'single';
        } else if (utilityEntries.length > 0) {
            toLoad = [...utilityEntries];
            targetMode = 'stems';
            if (stemState.main) stemState.main.solo = false;
        } else {
            mode = 'none';
            notifyState();
            return { ok: false, error: 'No audio tracks provided.' };
        }

        // Sequential track loading (1 track at a time) to prevent iOS Safari RAM spikes & "Load failed"
        let loadedCount = 0;
        let cachedTrackCount = 0;
        const failedTracks = [];
        if (callbacks.onLoadProgress) callbacks.onLoadProgress(0, toLoad.length, toLoad[0] ? toLoad[0][0] : '');

        for (let i = 0; i < toLoad.length; i++) {
            if (myToken !== _loadToken) {
                return { ok: false, stale: true, aborted: true };
            }
            const [slot, url] = toLoad[i];
            if (callbacks.onLoadProgress) callbacks.onLoadProgress(i, toLoad.length, slot);
            try {
                const resDecoded = await fetchAndDecode(url, signal, myToken);
                if (myToken !== _loadToken) {
                    return { ok: false, stale: true, aborted: true };
                }
                const decoded = resDecoded && resDecoded.buffer ? resDecoded.buffer : resDecoded;
                buffers[slot] = decoded;
                if (decoded && decoded.duration > duration) duration = decoded.duration;
                loadedCount++;
                if (resDecoded && resDecoded.fromOfflineCache) cachedTrackCount++;
                if (callbacks.onLoadProgress) callbacks.onLoadProgress(loadedCount, toLoad.length, slot);
            } catch (err) {
                if (myToken !== _loadToken || (err && err.name === 'AbortError')) {
                    return { ok: false, stale: true, aborted: true };
                }
                failedTracks.push({ slot, url, error: (err && err.message) || 'Load failed' });
            }
        }

        if (myToken !== _loadToken) {
            return { ok: false, stale: true, aborted: true };
        }

        // Partial-success tolerance: keep any successfully decoded tracks playable
        if (Object.keys(buffers).length > 0) {
            const loadedMusical = MUSICAL_STEM_ORDER.filter((k) => Boolean(buffers[k]));
            const loadedUtility = UTILITY_TRACK_ORDER.filter((k) => Boolean(buffers[k]));
            mode = (loadedMusical.length > 0 || (!buffers.main && loadedUtility.length > 0)) ? 'stems' : targetMode;
            _loadedSignature = signature;
            _loadedFromOfflineCache = (loadedCount > 0 && cachedTrackCount === loadedCount);
            _lastFailedTracks = failedTracks;
            _lastLoadError = failedTracks.length > 0 ? failedTracks[0].error : '';
            loopEnd = duration;
            notifyState();
            return {
                ok: true,
                cached: false,
                mode,
                duration,
                stems: Object.keys(buffers),
                musicalStems: loadedMusical,
                utilityTracks: loadedUtility,
                hasMain: Boolean(buffers.main),
                loadedFromOfflineCache: _loadedFromOfflineCache,
                failedTracks,
                partial: failedTracks.length > 0
            };
        }

        // Graceful Single-Track HTML5 <audio> Fallback when decodeAudioData fails on constrained mobile devices
        if (normalizedMap.main && musicalEntries.length === 0) {
            const fb = await tryLoadHtml5Fallback(normalizedMap.main, myToken);
            if (fb && fb.stale) {
                return { ok: false, stale: true, aborted: true };
            }
            if (fb && fb.ok && fb.el) {
                _htmlAudio = fb.el;
                _htmlAudioUrl = normalizedMap.main;
                _htmlAudioObjectUrl = fb.objectUrl || '';
                _loadedFromOfflineCache = Boolean(fb.fromOfflineCache);
                mode = 'html5';
                duration = fb.duration || 240;
                loopEnd = duration;
                _loadedSignature = signature;
                _lastFailedTracks = [];
                _lastLoadError = '';
                _htmlAudio.onended = () => {
                    if (mode !== 'html5') return;
                    isPlaying = false;
                    offsetSec = 0;
                    armedRegionIdx = -1;
                    repeatOnceConsumed.clear();
                    if (rafId) {
                        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
                        else clearTimeout(rafId);
                        rafId = null;
                    }
                    notifyState();
                    notifyRegionChange();
                    if (callbacks.onEnded) callbacks.onEnded();
                };
                updateStemGains();
                notifyState();
                return {
                    ok: true,
                    cached: false,
                    mode: 'html5',
                    duration,
                    stems: ['main'],
                    musicalStems: [],
                    utilityTracks: [],
                    hasMain: true,
                    html5Fallback: true,
                    loadedFromOfflineCache: _loadedFromOfflineCache,
                    failedTracks: [],
                    partial: false
                };
            }
        }

        mode = 'none';
        _lastFailedTracks = failedTracks;
        _lastLoadError = (failedTracks[0] && failedTracks[0].error) || 'Load failed';
        notifyState();
        return { ok: false, error: _lastLoadError, failedTracks };
    }

    function configureSilentTimer(durationSec) {
        stop();
        teardownHtmlAudio();
        buffers = {};
        _loadedSignature = '';
        _loadedFromOfflineCache = false;
        mode = 'silent';
        duration = Math.max(30, Math.min(7200, Number(durationSec) || 240));
        offsetSec = 0;
        loopEnabled = false;
        loopStart = 0;
        loopEnd = duration;
        activeRegionIdx = findRegionAtTime(0);
        armedRegionIdx = -1;
        repeatOnceConsumed.clear();
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(0, duration);
        notifyState();
        notifyRegionChange();
        return { ok: true, mode: 'silent', duration };
    }

    function startSilentTimer(durationSec) {
        if (mode !== 'silent' || (durationSec && durationSec > 0 && duration <= 0)) {
            configureSilentTimer(durationSec || duration || 240);
        }
        if (isPlaying) return;
        silentStartPerf = nowPerfMs();
        isPlaying = true;
        notifyState();
        scheduleTick();
    }

    function pauseSilentTimer() {
        if (mode !== 'silent' || !isPlaying) return;
        offsetSec = getCurrentTime();
        isPlaying = false;
        if (rafId) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
            else clearTimeout(rafId);
            rafId = null;
        }
        notifyState();
    }

    function stopSilentTimer() {
        if (mode !== 'silent') return;
        isPlaying = false;
        offsetSec = 0;
        armedRegionIdx = -1;
        repeatOnceConsumed.clear();
        if (rafId) {
            if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
            else clearTimeout(rafId);
            rafId = null;
        }
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(0, duration);
        notifyState();
        notifyRegionChange();
    }

    async function play() {
        if (mode === 'silent') {
            startSilentTimer();
            return;
        }
        if (mode === 'html5' && _htmlAudio) {
            if (isPlaying) return;
            try {
                _htmlAudio.currentTime = Math.max(0, Math.min(offsetSec, Math.max(0, duration - 0.1)));
                _htmlAudio.playbackRate = tempo;
                updateStemGains();
                await _htmlAudio.play();
                isPlaying = true;
                notifyState();
                scheduleTick();
            } catch (_) {}
            return;
        }
        if (mode === 'none' || duration <= 0) return;
        await ensureContext();
        if (!ctx || isPlaying) return;
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            try { await ctx.resume(); } catch (_) {}
        }

        teardownSources();
        const startAt = ctx.currentTime + 0.04;
        const clampedOffset = Math.max(0, Math.min(offsetSec, Math.max(0, duration - 0.1)));
        startCtxTime = startAt;
        offsetSec = clampedOffset;

        if (masterGain) {
            try {
                masterGain.gain.cancelScheduledValues(ctx.currentTime);
                masterGain.gain.setValueAtTime(1.0, ctx.currentTime);
            } catch (_) {}
        }

        Object.keys(buffers).forEach((slot) => {
            const src = ctx.createBufferSource();
            src.buffer = buffers[slot];
            src.playbackRate.value = tempo;

            const gain = ctx.createGain();
            const targetBus = isUtilitySlot(slot) ? utilityBus : mixBus;
            src.connect(gain);
            gain.connect(targetBus);

            activeSources[slot] = src;
            stemGains[slot] = gain;
            src.start(startAt, clampedOffset);
        });

        updateStemGains();
        applyPitchFactor();
        isPlaying = true;
        notifyState();
        scheduleTick();
    }

    function pause() {
        if (mode === 'silent') {
            pauseSilentTimer();
            return;
        }
        if (mode === 'html5' && _htmlAudio) {
            if (!isPlaying) return;
            offsetSec = getCurrentTime();
            isPlaying = false;
            try { _htmlAudio.pause(); } catch (_) {}
            if (rafId) {
                if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
                else clearTimeout(rafId);
                rafId = null;
            }
            notifyState();
            return;
        }
        if (!isPlaying) return;
        offsetSec = getCurrentTime();
        isPlaying = false;
        teardownSources();
        notifyState();
    }

    function stop() {
        if (mode === 'silent') {
            stopSilentTimer();
            return;
        }
        if (mode === 'html5' && _htmlAudio) {
            isPlaying = false;
            offsetSec = 0;
            armedRegionIdx = -1;
            repeatOnceConsumed.clear();
            try {
                _htmlAudio.pause();
                _htmlAudio.currentTime = 0;
            } catch (_) {}
            if (rafId) {
                if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rafId);
                else clearTimeout(rafId);
                rafId = null;
            }
            if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(0, duration);
            notifyState();
            notifyRegionChange();
            return;
        }
        isPlaying = false;
        offsetSec = 0;
        armedRegionIdx = -1;
        repeatOnceConsumed.clear();
        teardownSources();
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(0, duration);
        notifyState();
        notifyRegionChange();
    }

    async function seek(sec) {
        const target = Math.max(0, Math.min(Number(sec) || 0, duration));
        if (mode === 'silent') {
            offsetSec = target;
            if (isPlaying) silentStartPerf = nowPerfMs();
            activeRegionIdx = findRegionAtTime(target);
            if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(target, duration);
            notifyState();
            notifyRegionChange();
            return;
        }
        if (mode === 'html5' && _htmlAudio) {
            offsetSec = target;
            try { _htmlAudio.currentTime = target; } catch (_) {}
            activeRegionIdx = findRegionAtTime(target);
            if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(target, duration);
            notifyState();
            notifyRegionChange();
            return;
        }
        const wasPlaying = isPlaying;
        if (wasPlaying) {
            isPlaying = false;
            teardownSources();
        }
        offsetSec = target;
        activeRegionIdx = findRegionAtTime(target);
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(target, duration);
        if (wasPlaying) {
            await play();
        } else {
            notifyState();
            notifyRegionChange();
        }
    }

    function setRegions(list) {
        const arr = Array.isArray(list) ? list : [];
        regions = arr
            .filter((r) => r && typeof r === 'object' && r.name)
            .map((r, i) => ({
                id: String(r.id || `reg_${i + 1}`),
                name: String(r.name),
                start: Math.max(0, Number(r.start) || 0),
                end: Math.max(Number(r.start) || 0, Number(r.end) || (Number(r.start) || 0)),
                color: String(r.color || '#3B82F6'),
                mode: VALID_REGION_MODES.has(r.mode) ? r.mode : 'continue'
            }))
            .sort((a, b) => a.start - b.start);
        repeatOnceConsumed.clear();
        armedRegionIdx = -1;
        activeRegionIdx = findRegionAtTime(getCurrentTime());
        notifyRegionChange();
    }

    function setRegionMode(idx, nextMode) {
        if (!regions[idx] || !VALID_REGION_MODES.has(nextMode)) return false;
        regions[idx].mode = nextMode;
        repeatOnceConsumed.delete(idx);
        notifyRegionChange();
        return true;
    }

    async function armRegion(idx) {
        if (!regions[idx]) return { action: 'none' };
        if (!isPlaying) {
            armedRegionIdx = -1;
            activeRegionIdx = idx;
            await seek(regions[idx].start);
            return { action: 'seeked', region: regions[idx], idx };
        }
        armedRegionIdx = idx;
        notifyRegionChange({ reason: 'armed-set', armedRegionIdx: idx });
        return { action: 'armed', region: regions[idx], idx };
    }

    function clearArmedRegion() {
        armedRegionIdx = -1;
        notifyRegionChange({ reason: 'armed-cleared' });
    }

    async function jumpToRegionNow(idx) {
        if (!regions[idx]) return false;
        armedRegionIdx = -1;
        repeatOnceConsumed.delete(idx);
        await crossfadeSeek(regions[idx].start, { reason: 'instant-jump', toIdx: idx, target: regions[idx] });
        return true;
    }

    function setSemitones(val) {
        semitones = Math.max(-6, Math.min(6, Number(val) || 0));
        applyPitchFactor();
        notifyState();
    }

    function setTempo(val) {
        const newTempo = Math.max(0.7, Math.min(1.2, Number(val) || 1.0));
        if (mode === 'html5' && _htmlAudio) {
            try { _htmlAudio.playbackRate = newTempo; } catch (_) {}
        } else if (isPlaying) {
            if (mode === 'silent') {
                offsetSec = getCurrentTime();
                silentStartPerf = nowPerfMs();
            } else if (ctx) {
                offsetSec = getCurrentTime();
                startCtxTime = ctx.currentTime;
                Object.values(activeSources).forEach((src) => {
                    src.playbackRate.setValueAtTime(newTempo, ctx.currentTime);
                });
            }
        }
        tempo = newTempo;
        applyPitchFactor();
        notifyState();
    }

    function setStemVolume(slot, vol) {
        const key = normalizeSlot(slot);
        if (!stemState[key]) return;
        const parsed = Number(vol);
        stemState[key].volume = Math.max(0, Math.min(1.25, Number.isFinite(parsed) ? parsed : 1.0));
        if (isUtilitySlot(key)) persistUtilityMix(key);
        updateStemGains();
        notifyState();
    }

    function toggleStemMute(slot) {
        const key = normalizeSlot(slot);
        if (!stemState[key]) return;
        stemState[key].muted = !stemState[key].muted;
        if (isUtilitySlot(key)) persistUtilityMix(key);
        updateStemGains();
        notifyState();
    }

    function toggleStemSolo(slot) {
        const key = normalizeSlot(slot);
        if (!stemState[key]) return;
        stemState[key].solo = !stemState[key].solo;
        updateStemGains();
        notifyState();
    }

    function clearSolo() {
        TRACK_ORDER.forEach((k) => {
            stemState[k].solo = false;
        });
        if (stemState.main) stemState.main.solo = false;
        updateStemGains();
        notifyState();
    }

    function resetMixer() {
        TRACK_ORDER.forEach((k) => {
            stemState[k].volume = 1.0;
            stemState[k].muted = false;
            stemState[k].solo = false;
        });
        if (stemState.main) {
            stemState.main.volume = 1.0;
            stemState.main.muted = false;
            stemState.main.solo = false;
        }
        persistUtilityMix();
        updateStemGains();
        notifyState();
    }

    function setLoopPoints(a, b, enabled) {
        if (a !== undefined && a !== null) loopStart = Math.max(0, Math.min(duration, Number(a)));
        if (b !== undefined && b !== null) loopEnd = Math.max(0, Math.min(duration, Number(b)));
        if (enabled !== undefined) loopEnabled = Boolean(enabled);
        notifyState();
    }

    async function toggleMetronome(bpm, timeSig) {
        if (metroRunning) {
            stopMetronome();
            return false;
        }
        await ensureContext();
        if (!ctx) return false;
        metroBpm = Math.max(40, Math.min(220, parseInt(bpm, 10) || 72));
        const sigNum = parseInt(String(timeSig || '4/4').split('/')[0], 10);
        metroBeatsPerBar = (sigNum >= 2 && sigNum <= 12) ? sigNum : 4;
        metroBeat = 0;
        metroRunning = true;

        const playClick = () => {
            if (!metroRunning || !ctx) return;
            const clickGain = getTrackEffectiveGain('click');
            const isDownbeat = (metroBeat % metroBeatsPerBar) === 0;
            metroBeat++;
            if (clickGain <= 0.005) return;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.frequency.value = isDownbeat ? 1180 : 780;
            const peak = Math.min(0.45, (isDownbeat ? 0.28 : 0.16) * clickGain);
            g.gain.setValueAtTime(peak, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.05);
        };

        playClick();
        metroTimer = setInterval(playClick, Math.round(60000 / metroBpm));
        notifyState();
        return true;
    }

    function stopMetronome() {
        if (metroTimer) { clearInterval(metroTimer); metroTimer = null; }
        metroRunning = false;
        notifyState();
    }

    function setCallbacks(cbs) {
        callbacks = { ...callbacks, ...cbs };
    }

    function getState() {
        return {
            isPlaying, mode, duration, currentTime: getCurrentTime(),
            semitones, tempo, loopEnabled, loopStart, loopEnd,
            availableStems: TRACK_ORDER.filter((k) => Boolean(buffers[k])),
            loadedTracks: mode === 'html5' ? ['main'] : Object.keys(buffers),
            hasMainTrack: Boolean(buffers.main) || mode === 'html5',
            hasClickAudio: Boolean(buffers.click),
            hasCueAudio: Boolean(buffers.cues),
            html5Fallback: mode === 'html5',
            loadedFromOfflineCache: _loadedFromOfflineCache,
            loadedSignature: _loadedSignature,
            loadedSongId: _loadedSongId,
            loadToken: _loadToken,
            failedTracks: _lastFailedTracks.slice(),
            lastLoadError: _lastLoadError,
            anySolo: hasAnySolo(),
            trackOrder: TRACK_ORDER.slice(),
            stemState: JSON.parse(JSON.stringify(stemState)),
            metroRunning,
            regions: regions.map((r) => ({ ...r })),
            activeRegionIdx,
            armedRegionIdx
        };
    }

    function clearTrackCache() {
        _loadedSignature = '';
    }

    function getLoadedSignature() {
        return _loadedSignature;
    }

    return {
        WORSHIP_OFFLINE_AUDIO_CACHE,
        get loadedFromOfflineCache() { return _loadedFromOfflineCache; },
        normalizeMediaCacheUrl,
        getCachedAudioResponse,
        cacheAudioUrl,
        deleteCachedAudioUrls,
        clearAllOfflineAudioCache,
        getOfflineAudioCacheStats,
        fetchTrackArrayBuffer,
        loadTracks,
        clearTrackCache,
        getLoadedSignature,
        configureSilentTimer,
        startSilentTimer,
        pauseSilentTimer,
        stopSilentTimer,
        play, pause, stop, seek,
        crossfadeSeek,
        setRegions, setRegionMode, armRegion, clearArmedRegion, jumpToRegionNow,
        setSemitones, setTempo,
        setStemVolume, toggleStemMute, toggleStemSolo,
        clearSolo, resetMixer,
        isTrackAudible, getTrackEffectiveGain, getTrackOrder, getTrackBus,
        getClickGain, getCueGain, playCueTone,
        setLoopPoints, toggleMetronome, stopMetronome,
        setCallbacks, getState
    };
})();
