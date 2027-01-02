// ==============================================================================
// FOG WORSHIP HUB V2.3 — STAGE TRAXX 4 REAL-TIME AUDIO, REGIONS & SILENT ENGINE
// Supports Single MP3 + 4-Stem Mixer + Voice Cues Channel, Pitch Shift (-6..+6),
// Tempo (0.75x..1.15x), A-B Loop, Quantized Audio Regions (Arm-vs-Jump + 40ms
// anti-click micro-crossfade), Offline Cue Tones, Metronome, & Lyrics-Only Timer.
// ==============================================================================

window.WorshipAudioEngine = (function() {
    const CUE_MIX_STORAGE_KEY = 'fog_worship_cue_mix_v1';
    const REGION_LOOKAHEAD_SEC = 0.25;
    const CROSSFADE_HALF_SEC = 0.02; // 20ms down + 20ms up = ~40ms micro-crossfade
    const VALID_REGION_MODES = new Set(['continue', 'repeat_once', 'repeat', 'skip', 'pause']);

    let ctx = null;
    let workletLoaded = false;
    let pitchNode = null;
    let masterGain = null;
    let mixBus = null;

    // Decoded AudioBuffers keyed by track slot: { main?, vocals?, drums?, bass?, other? }
    let buffers = {};
    let activeSources = {};
    let stemGains = {};
    let mode = 'none'; // 'single' | 'stems' | 'silent' | 'none'

    const stemState = {
        vocals: { volume: 1.0, muted: false, solo: false },
        drums:  { volume: 1.0, muted: false, solo: false },
        bass:   { volume: 1.0, muted: false, solo: false },
        other:  { volume: 1.0, muted: false, solo: false },
        cues:   { volume: 0.85, muted: false, solo: false }
    };

    // Restore saved Voice Cues channel state so singers/drummers keep their local preference
    try {
        const savedCue = typeof localStorage !== 'undefined' ? localStorage.getItem(CUE_MIX_STORAGE_KEY) : null;
        if (savedCue) {
            const parsed = JSON.parse(savedCue);
            if (parsed && typeof parsed === 'object') {
                if (Number.isFinite(Number(parsed.volume))) {
                    stemState.cues.volume = Math.max(0, Math.min(1.5, Number(parsed.volume)));
                }
                if (typeof parsed.muted === 'boolean') stemState.cues.muted = parsed.muted;
                if (typeof parsed.solo === 'boolean') stemState.cues.solo = parsed.solo;
            }
        }
    } catch (_) {}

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

    // Quantized Audio Regions state (Stage Traxx 4 Arm-vs-Jump)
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

    function persistCueMix() {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(CUE_MIX_STORAGE_KEY, JSON.stringify({
                    volume: stemState.cues.volume,
                    muted: stemState.cues.muted,
                    solo: stemState.cues.solo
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
            masterGain = ctx.createGain();
            masterGain.connect(ctx.destination);

            if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
                try {
                    await ctx.audioWorklet.addModule('/js/worship-pitch-worklet.js?v=251');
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

    function updateStemGains() {
        if (mode !== 'stems') return;
        const audioStems = ['vocals', 'drums', 'bass', 'other'];
        const anySolo = audioStems.some((k) => buffers[k] && stemState[k].solo);
        audioStems.forEach((k) => {
            const g = stemGains[k];
            if (!g) return;
            const st = stemState[k];
            let gainVal = st.volume;
            if (st.muted) gainVal = 0;
            if (anySolo && !st.solo) gainVal = 0;
            g.gain.setTargetAtTime(gainVal, ctx ? ctx.currentTime : 0, 0.015);
        });
    }

    function getCueGain() {
        const c = stemState.cues;
        if (!c || c.muted) return 0;
        return Math.max(0, Math.min(1.5, Number(c.volume) || 0));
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
            src.connect(gain);
            gain.connect(mixBus);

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
                availableStems: Object.keys(buffers).filter((k) => k !== 'main'),
                stemState: JSON.parse(JSON.stringify(stemState)),
                metroRunning,
                activeRegionIdx,
                armedRegionIdx,
                regionsCount: regions.length
            });
        }
    }

    async function fetchAndDecode(url) {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
    }

    async function loadTracks(trackMap) {
        stop();
        await ensureContext();
        buffers = {};
        duration = 0;
        offsetSec = 0;
        loopEnabled = false;
        loopStart = 0;
        loopEnd = 0;
        activeRegionIdx = -1;
        armedRegionIdx = -1;
        repeatOnceConsumed.clear();

        const entries = Object.entries(trackMap || {}).filter(([, url]) => Boolean(url));
        if (entries.length === 0) {
            mode = 'none';
            notifyState();
            return { ok: false, error: 'No audio tracks provided.' };
        }

        const hasStems = entries.some(([k]) => k !== 'main');
        const toLoad = hasStems ? entries.filter(([k]) => k !== 'main') : entries.slice(0, 1);
        mode = hasStems ? 'stems' : 'single';

        let loadedCount = 0;
        if (callbacks.onLoadProgress) callbacks.onLoadProgress(0, toLoad.length);

        await Promise.all(toLoad.map(async ([slot, url]) => {
            const decoded = await fetchAndDecode(url);
            buffers[slot] = decoded;
            if (decoded.duration > duration) duration = decoded.duration;
            loadedCount++;
            if (callbacks.onLoadProgress) callbacks.onLoadProgress(loadedCount, toLoad.length);
        }));

        loopEnd = duration;
        notifyState();
        return { ok: true, mode, duration, stems: Object.keys(buffers) };
    }

    function configureSilentTimer(durationSec) {
        stop();
        buffers = {};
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
        if (mode === 'none' || duration <= 0) return;
        await ensureContext();
        if (!ctx || isPlaying) return;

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
            src.connect(gain);
            gain.connect(mixBus);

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
        if (isPlaying) {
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
        if (!stemState[slot]) return;
        stemState[slot].volume = Math.max(0, Math.min(1.5, Number(vol)));
        if (slot === 'cues') persistCueMix();
        else updateStemGains();
        notifyState();
    }

    function toggleStemMute(slot) {
        if (!stemState[slot]) return;
        stemState[slot].muted = !stemState[slot].muted;
        if (slot === 'cues') persistCueMix();
        else updateStemGains();
        notifyState();
    }

    function toggleStemSolo(slot) {
        if (!stemState[slot]) return;
        stemState[slot].solo = !stemState[slot].solo;
        if (slot === 'cues') persistCueMix();
        else updateStemGains();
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
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            const isDownbeat = (metroBeat % metroBeatsPerBar) === 0;
            osc.frequency.value = isDownbeat ? 1180 : 780;
            g.gain.setValueAtTime(isDownbeat ? 0.28 : 0.16, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
            osc.connect(g);
            g.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.05);
            metroBeat++;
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
            availableStems: Object.keys(buffers).filter((k) => k !== 'main'),
            stemState: JSON.parse(JSON.stringify(stemState)),
            metroRunning,
            regions: regions.map((r) => ({ ...r })),
            activeRegionIdx,
            armedRegionIdx
        };
    }

    return {
        loadTracks,
        configureSilentTimer,
        startSilentTimer,
        pauseSilentTimer,
        stopSilentTimer,
        play, pause, stop, seek,
        crossfadeSeek,
        setRegions, setRegionMode, armRegion, clearArmedRegion, jumpToRegionNow,
        setSemitones, setTempo,
        setStemVolume, toggleStemMute, toggleStemSolo,
        getCueGain, playCueTone,
        setLoopPoints, toggleMetronome, stopMetronome,
        setCallbacks, getState
    };
})();
