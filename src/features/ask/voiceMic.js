// The microphone's sound at 16,000 steps a second, the way the ear wants it: 40 ms at a time. Runs beside the page (AudioWorklet), so nothing is lost while it draws.
class Mic extends AudioWorkletProcessor {
    constructor() { super(); this.at = 0; this.lastIn = 0; this.lastOut = 0; this.out = []; }
    process(inputs) {
        const c = inputs[0][0]; if (!c) return true;
        const step = sampleRate / 16000; const n = c.length; const x = new Float32Array(n);
        for (let i = 0; i < n; i++) x[i] = step >= 2 ? ((i ? c[i - 1] : this.lastIn) + c[i] + (i + 1 < n ? c[i + 1] : c[i])) / 3 : c[i];
        let t = this.at;
        for (; t < n - 1; t += step) { const k = Math.floor(t); const a = k < 0 ? this.lastOut : x[k]; this.out.push(a + (x[k + 1] - a) * (t - k)); }
        this.at = t - n; this.lastIn = c[n - 1]; this.lastOut = x[n - 1];
        if (this.out.length >= 640) { const o = Float32Array.from(this.out); this.out = []; this.port.postMessage(o, [o.buffer]); }
        return true;
    }
}
registerProcessor('drillrig-mic', Mic);
