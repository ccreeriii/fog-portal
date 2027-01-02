// ==============================================================================
// FOG WORSHIP HUB V2.2 — TIER 3 REAL-TIME KEY-SHIFTER & 4-STEM REHEARSAL ENGINE
// Supports Single MP3 + Synchronized 4-Stem Mixer, Pitch Shift (-6..+6 semitones),
// Tempo (0.75x..1.15x), A-B Looping, Metronome, and HTTPS/HTTP Auto-Fallback.
// ==============================================================================

window.WorshipAudioEngine = (function() {
    let ctx = null;
    let workletLoaded = false;
    let pitchNode = null;
    let masterGain = null;
    let mixBus = null;

    // Decoded AudioBuffers keyed by track slot: { main?, vocals?, drums?, bass?, other? }
    let buffers = {};
    let activeSources = {};
    let stemGains = {};
    let mode = 'none'; // 'single' | 'stems' | 'none'

    const stemState = {
        vocals: { volume: 1.0, muted: false, solo: false },
        drums:  { volume: 1.0, muted: false, solo: false },
        bass:   { volume: 1.0, muted: false, solo: false },
        other:  { volume: 1.0, muted: false, solo: false }
    };

    let duration = 0;
    let offsetSec = 0;
    let startCtxTime = 0;
    let isPlaying = false;
    let semitones = 0;
    let tempo = 1.0;
    let loopEnabled = false;
    let loopStart = 0;
    let loopEnd = 0;
    let rafId = null;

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
        onLoadProgress: null
    };

    async function ensureContext() {
        if (!ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            ctx = new AudioCtx();
            mixBus = ctx.createGain();
            masterGain = ctx.createGain();
            masterGain.connect(ctx.destination);

            if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
                try {
                    await ctx.audioWorklet.addModule('/js/worship-pitch-worklet.js?v=250');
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
        if (ctx.state === 'suspended') {
            await ctx.resume();
        }
        applyPitchFactor();
    }

    function attachFallbackPitchNode() {
        // Fallback for non-HTTPS local testing: identical stereo Hann-windowed pitch shifter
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
        // Compensate for tempo playbackRate so key & tempo stay 100% independent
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
        const anySolo = Object.keys(stemState).some((k) => buffers[k] && stemState[k].solo);
        Object.keys(stemState).forEach((k) => {
            const g = stemGains[k];
            if (!g) return;
            const st = stemState[k];
            let gainVal = st.volume;
            if (st.muted) gainVal = 0;
            if (anySolo && !st.solo) gainVal = 0;
            g.gain.setTargetAtTime(gainVal, ctx ? ctx.currentTime : 0, 0.015);
        });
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
        if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    }

    function getCurrentTime() {
        if (!isPlaying || !ctx) return Math.min(offsetSec, duration);
        const elapsed = (ctx.currentTime - startCtxTime) * tempo;
        return Math.min(offsetSec + elapsed, duration);
    }

    function tick() {
        if (!isPlaying) return;
        const now = getCurrentTime();
        if (loopEnabled && loopEnd > loopStart + 0.3 && now >= loopEnd) {
            seek(loopStart);
            return;
        }
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(now, duration);
        if (now >= duration - 0.05 && duration > 0) {
            isPlaying = false;
            offsetSec = 0;
            teardownSources();
            notifyState();
            if (callbacks.onEnded) callbacks.onEnded();
            return;
        }
        rafId = requestAnimationFrame(tick);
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
                metroRunning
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

    async function play() {
        if (mode === 'none' || duration <= 0) return;
        await ensureContext();
        if (isPlaying) return;

        teardownSources();
        const startAt = ctx.currentTime + 0.04;
        const clampedOffset = Math.max(0, Math.min(offsetSec, Math.max(0, duration - 0.1)));
        startCtxTime = startAt;
        offsetSec = clampedOffset;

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
        rafId = requestAnimationFrame(tick);
    }

    function pause() {
        if (!isPlaying) return;
        offsetSec = getCurrentTime();
        isPlaying = false;
        teardownSources();
        notifyState();
    }

    function stop() {
        isPlaying = false;
        offsetSec = 0;
        teardownSources();
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(0, duration);
        notifyState();
    }

    async function seek(sec) {
        const target = Math.max(0, Math.min(Number(sec) || 0, duration));
        const wasPlaying = isPlaying;
        if (wasPlaying) {
            isPlaying = false;
            teardownSources();
        }
        offsetSec = target;
        if (callbacks.onTimeUpdate) callbacks.onTimeUpdate(target, duration);
        if (wasPlaying) {
            await play();
        } else {
            notifyState();
        }
    }

    function setSemitones(val) {
        semitones = Math.max(-6, Math.min(6, Number(val) || 0));
        applyPitchFactor();
        notifyState();
    }

    function setTempo(val) {
        const newTempo = Math.max(0.7, Math.min(1.2, Number(val) || 1.0));
        if (isPlaying && ctx) {
            offsetSec = getCurrentTime();
            startCtxTime = ctx.currentTime;
            Object.values(activeSources).forEach((src) => {
                src.playbackRate.setValueAtTime(newTempo, ctx.currentTime);
            });
        }
        tempo = newTempo;
        applyPitchFactor();
        notifyState();
    }

    function setStemVolume(slot, vol) {
        if (!stemState[slot]) return;
        stemState[slot].volume = Math.max(0, Math.min(1.5, Number(vol)));
        updateStemGains();
        notifyState();
    }

    function toggleStemMute(slot) {
        if (!stemState[slot]) return;
        stemState[slot].muted = !stemState[slot].muted;
        updateStemGains();
        notifyState();
    }

    function toggleStemSolo(slot) {
        if (!stemState[slot]) return;
        stemState[slot].solo = !stemState[slot].solo;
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
            metroRunning
        };
    }

    return {
        loadTracks, play, pause, stop, seek,
        setSemitones, setTempo,
        setStemVolume, toggleStemMute, toggleStemSolo,
        setLoopPoints, toggleMetronome, stopMetronome,
        setCallbacks, getState
    };
})();
