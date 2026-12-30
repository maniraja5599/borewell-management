// A question recorded by the app and written down by Google (src/features/ask/askHear.js): when it stops by itself, what is sent, and
// that the microphone is always let go.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cloud = { session: { user: {} }, answer: { data: { text: ' டீசல்  எவ்வளவு ' }, error: null }, sent: [] };
vi.mock('../src/cloud/auth.js', () => ({ getSupabase: async () => ({
    auth: { getSession: async () => ({ data: { session: cloud.session } }) },
    functions: { invoke: async (name, o) => { cloud.sent.push([name, o]); return typeof cloud.answer === 'function' ? cloud.answer() : cloud.answer; } }
}) }));
const { meter, record } = await import('../src/features/ask/askHear.js');

const run = (list) => { const m = meter(); let last = ''; let ms = 0; for (const [v, long] of list) for (let i = 0; i < long; i += 50) { last = m.add(v); ms += 50; if (!['wait', 'talk'].includes(last)) return [last, ms, m.dead()]; } return [last, ms, m.dead()]; };
describe('when it stops by itself', () => {
    it('a quiet place: after the words and a short silence', () => { expect(run([[0.003, 1000], [0.12, 2000], [0.004, 5000]])).toEqual(['done', 4800, false]); });
    it('a short stop between two words does not end it', () => { expect(run([[0.003, 500], [0.1, 900], [0.004, 1000], [0.1, 900], [0.004, 1500]])[0]).toBe('talk'); });
    it('a rig running behind: the voice stands out of it, the noise is not a voice', () => {
        expect(run([[0.03, 1000], [0.16, 2000], [0.03, 5000]])).toEqual(['done', 4800, false]);
        expect(run([[0.03, 20000]])).toEqual(['none', 9000, false]);
    });
    it('as measured on a real iPhone (30 Dec 2026): a knock is not a question, the voice after it is; the noise of a room is not one either', () => {
        expect(run([[0.003, 1400], [0.04, 100], [0.015, 250], [0.24, 50], [0.05, 50], [0.0025, 1900]])[0]).toBe('wait');
        expect(run([[0.003, 1400], [0.24, 100], [0.0025, 2000], [0.12, 1400], [0.0025, 3000]])).toEqual(['done', 6700, false]);
        expect(run([[0.12, 1500], [0.012, 3000]])).toEqual(['done', 3300, false]); // the room goes on: the voice is over all the same
    });
    it('somebody very soft is sent after 9 s, not told that nothing was heard', () => { expect(run([[0.002, 1000], [0.014, 1500], [0.002, 9000]])).toEqual(['most', 9000, false]); });
    it('nothing said: 9 s; talking on and on: 15 s; a dead microphone is known', () => {
        expect(run([[0.002, 20000]])).toEqual(['none', 9000, false]);
        expect(run([[0.002, 200], ...Array.from({ length: 40 }, () => [[0.12, 400], [0.005, 100]]).flat()])).toEqual(['most', 15000, false]);
        expect(run([[0, 20000]])).toEqual(['none', 9000, true]);
    });
});

let tracks; let level; let made;
const phone = ({ deny = '', type = 'audio/mp4' } = {}) => {
    tracks = []; made = [];
    class Rec { constructor(s, o) { this.state = 'inactive'; this.mimeType = o.mimeType; made.push(this); } static isTypeSupported(t) { return t === type; } start() { this.state = 'recording'; } stop() { if (this.state !== 'recording') throw new Error('not recording'); this.state = 'inactive'; this.ondataavailable({ data: new Blob(['voice']) }); this.onstop(); } }
    class Sound { createAnalyser() { return { getFloatTimeDomainData: (w) => w.fill(level) }; } createMediaStreamSource() { return { connect() {} }; } async resume() {} async close() { this.shut = true; } }
    vi.stubGlobal('MediaRecorder', Rec);
    vi.stubGlobal('window', { MediaRecorder: Rec, AudioContext: Sound });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => { if (deny) throw Object.assign(new Error('no'), { name: deny }); const t = { on: true, stop() { this.on = false; } }; tracks.push(t); return { getTracks: () => [t] }; } } });
};
const open = (lang = 'ta') => { const o = { end: [], ready: 0, busy: 0 }; o.ear = record({ lang, onReady: () => o.ready++, onBusy: () => o.busy++, onEnd: (...a) => o.end.push(a), whyMic: (n) => `mic:${n}` }); return o; };
const pass = (ms) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => { vi.useFakeTimers(); Object.assign(cloud, { session: { user: {} }, answer: { data: { text: ' டீசல்  எவ்வளவு ' }, error: null }, sent: [] }); level = 0.003; phone(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('recording a question', () => {
    it('speaks, is quiet: sent once with its language and kind of sound, the words come back, the microphone is let go', async () => {
        const o = open('ta'); await pass(500); expect([o.ready, tracks[0].on]).toEqual([1, true]); level = 0.1; await pass(1500); level = 0.003; await pass(2000);
        expect([o.busy, tracks[0].on]).toEqual([1, false]); expect(o.end).toEqual([[['டீசல் எவ்வளவு'], '']]);
        expect(cloud.sent.length).toBe(1); const [name, b] = cloud.sent[0]; expect(name).toBe('drillrig-hear'); expect(b.headers).toEqual({ 'x-lang': 'ta', 'x-sound': 'audio/mp4' }); expect(b.body).toBeInstanceOf(Blob);
    });
    it('OK while speaking = that was all; a kind of sound with its codec is sent plain', async () => {
        phone({ type: 'audio/webm;codecs=opus' }); const o = open('kn'); await pass(100); level = 0.1; await pass(600); o.ear.stop(); o.ear.stop(); await pass(10);
        expect(o.end).toEqual([[['டீசல் எவ்வளவு'], '']]); expect(cloud.sent.map(([, b]) => b.headers)).toEqual([{ 'x-lang': 'kn', 'x-sound': 'audio/webm' }]);
    });
    it('nothing said, or a dead microphone: nothing is sent', async () => {
        const o = open(); await pass(9200); expect(o.end).toEqual([[[], 'quiet']]);
        level = 0; const d = open(); await pass(9200); expect(d.end).toEqual([[[], 'stuck']]); const s = open(); await pass(500); s.ear.stop(); await pass(5); expect(s.end).toEqual([[[], 'stuck']]);
        expect(cloud.sent).toEqual([]); expect(tracks.every((t) => !t.on)).toBe(true);
    });
    it('closed: nothing is sent, nothing comes, the microphone is let go, also when the phone was still asking', async () => {
        const o = open(); await pass(100); o.ear.drop(); await pass(30000); const q = open(); q.ear.drop(); await pass(30000);
        expect([o.end, q.end, cloud.sent]).toEqual([[], [], []]); expect(tracks.map((t) => t.on)).toEqual([false, false]);
    });
    it('every trouble has its reason', async () => {
        phone({ deny: 'NotAllowedError' }); const n = open(); await pass(5); expect(n.end).toEqual([[[], 'mic:NotAllowedError']]);
        phone(); const ask = async () => { const o = open(); await pass(100); level = 0.1; await pass(500); o.ear.stop(); await pass(25000); level = 0.003; return o.end; };
        cloud.session = null; expect(await ask()).toEqual([[[], 'sign']]); cloud.session = { user: {} };
        for (const [answer, why] of [[{ data: { why: 'full' } }, 'full'], [{ data: { text: '  ' } }, 'quiet'], [{ data: null, error: new Error('x') }, 'signal'], [() => new Promise(() => {}), 'signal'], [() => { throw new Error('gone'); }, 'signal']]) { cloud.answer = answer; expect(await ask(), why).toEqual([[[], why]]); }
        expect(tracks.every((t) => !t.on)).toBe(true);
    });
});
