// FOG Worship Hub V2.2 — Stereo Hann-Windowed Dual-Tap Pitch Shifter AudioWorklet
class WorshipPitchShifterProcessor extends AudioWorkletProcessor {
    static get parameterDescriptors() {
        return [
            { name: 'pitchFactor', defaultValue: 1.0, minValue: 0.5, maxValue: 2.0, automationRate: 'k-rate' }
        ];
    }

    constructor() {
        super();
        this.bufLen = 8192;
        this.mask = this.bufLen - 1;
        this.winSize = 2048;
        this.buffers = [new Float32Array(this.bufLen), new Float32Array(this.bufLen)];
        this.writeIdx = 0;
        this.phase = 0;
    }

    readInterp(buf, delay) {
        let pos = this.writeIdx - delay;
        while (pos < 0) pos += this.bufLen;
        const i0 = Math.floor(pos) & this.mask;
        const i1 = (i0 + 1) & this.mask;
        const frac = pos - Math.floor(pos);
        return buf[i0] + frac * (buf[i1] - buf[i0]);
    }

    process(inputs, outputs, parameters) {
        const input = inputs[0];
        const output = outputs[0];
        if (!input || !output || output.length === 0) return true;

        const pitchFactor = parameters.pitchFactor[0] || 1.0;
        const bypass = Math.abs(pitchFactor - 1.0) < 0.0005;
        const channels = Math.min(2, output.length);
        const frameCount = output[0].length;
        const phaseStep = (1.0 - pitchFactor) / this.winSize;

        for (let i = 0; i < frameCount; i++) {
            for (let ch = 0; ch < channels; ch++) {
                const inCh = input[ch] || input[0];
                this.buffers[ch][this.writeIdx] = inCh ? inCh[i] : 0;
            }

            if (bypass) {
                for (let ch = 0; ch < channels; ch++) {
                    const inCh = input[ch] || input[0];
                    output[ch][i] = inCh ? inCh[i] : 0;
                }
            } else {
                const p1 = this.phase;
                let p2 = p1 + 0.5;
                if (p2 >= 1.0) p2 -= 1.0;

                const d1 = p1 * this.winSize + 4;
                const d2 = p2 * this.winSize + 4;
                const w1 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p1));
                const w2 = 0.5 * (1.0 - Math.cos(6.283185307179586 * p2));

                for (let ch = 0; ch < channels; ch++) {
                    const s1 = this.readInterp(this.buffers[ch], d1);
                    const s2 = this.readInterp(this.buffers[ch], d2);
                    output[ch][i] = s1 * w1 + s2 * w2;
                }

                this.phase += phaseStep;
                if (this.phase < 0.0) this.phase += 1.0;
                if (this.phase >= 1.0) this.phase -= 1.0;
            }

            this.writeIdx = (this.writeIdx + 1) & this.mask;
        }

        return true;
    }
}

registerProcessor('worship-pitch-shifter', WorshipPitchShifterProcessor);
