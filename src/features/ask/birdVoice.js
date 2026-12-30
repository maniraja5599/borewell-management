// Chittu is a small bird, not a woman (owner, 30 Dec 2026, sample 3 of four): the sound that comes from Google is made higher here on the
// phone, and a small "keech keech" stands before it. All in one new sound, so every phone plays the same and nothing comes in between.
//   • Google speaks slower (pace.ts, 0.9); played 1.3 times as fast it is higher, and as quick as a person talks.
//   • The quiet moment at the start of Google's sound is cut off.
const RATE = 44100;
export const HIGHER = 1.3;
const CHIRP = 0.33; // seconds, with the small gap after it

/** "Keech keech": two short notes that go up (pure). */
export function chirp(rate = RATE) {
    const out = new Float32Array(Math.round(CHIRP * rate));
    for (const [at, long, low, up] of [[0, 0.09, 2600, 9000], [0.13, 0.12, 3000, 7000]]) {
        for (let i = 0; i < long * rate; i++) { const t = i / rate; out[Math.round(at * rate) + i] = 0.3 * Math.sin(Math.PI * t / long) * Math.sin(2 * Math.PI * (low * t + up * t * t)); }
    }
    return out;
}

/** The woman's sound → the bird's (pure): chirp, then the voice, higher and evenly loud. */
export function toBird(voice, rate = RATE) {
    let peak = 0; for (const v of voice) { const a = Math.abs(v); if (a > peak) peak = a; }
    if (peak < 0.01) return null; // no voice in it
    let from = 0; while (Math.abs(voice[from]) < peak * 0.03) from++;
    from = Math.max(0, from - Math.round(0.03 * rate));
    const first = chirp(rate); const n = Math.floor((voice.length - 1 - from) / HIGHER); const out = new Float32Array(first.length + n); out.set(first);
    const loud = Math.min(4, 0.88 / peak);
    for (let i = 0; i < n; i++) { const at = from + i * HIGHER; const k = Math.floor(at); out[first.length + i] = loud * (voice[k] + (voice[k + 1] - voice[k]) * (at - k)); }
    return out;
}

/** Samples → a WAV file, 16 bits, one channel (pure). */
export function wav(samples, rate = RATE) {
    const n = samples.length; const v = new DataView(new ArrayBuffer(44 + n * 2)); const put = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
    put(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    return new Blob([v.buffer], { type: 'audio/wav' });
}

/** The MP3 of Google → the sound of Chittu. A browser that cannot do it: null (the sound is played as it came). */
export async function birdSound(mp3) {
    try {
        const Room = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!Room) return null;
        const room = new Room(1, 1, RATE); const data = await mp3.arrayBuffer();
        const sound = await new Promise((ok, no) => { const p = room.decodeAudioData(data, ok, no); p?.catch?.(no); });
        const bird = toBird(sound.getChannelData(0)); return bird && wav(bird);
    } catch { return null; }
}
