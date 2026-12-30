// Speaking to Chittu (src/features/ask/askVoice.js): how the voice service of the phone is used, what is said when it does not
// work, and that a question written the way a phone writes a voice is understood.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAYS, TONGUES, byServer, heard, heardIn, listen, nameOf, whyOf } from '../src/features/ask/askVoice.js';
import { understand } from '../src/features/ask/askMath.js';

const piece = (...ways) => Object.assign(ways.map((transcript) => ({ transcript })), { isFinal: true });
let rec;
class Fake { constructor() { rec = this; this.did = []; } start() { this.did.push('start'); } stop() { this.did.push('stop'); } abort() { this.did.push('abort'); } }
const setup = (service = Fake, onLine = true, vendor = 'Google Inc.') => { vi.stubGlobal('window', { webkitSpeechRecognition: service }); vi.stubGlobal('navigator', { onLine, vendor }); };
/** A phone that can record: a microphone with one track. */
const recorder = () => {
    window.MediaRecorder = class { constructor() { this.state = 'inactive'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.onstop?.(); } }; vi.stubGlobal('MediaRecorder', window.MediaRecorder);
    navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) };
};
beforeEach(() => { vi.useFakeTimers(); setup(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const run = (lang = 'ta') => { const o = { text: [], end: [], ready: [] }; o.ear = listen({ lang, onReady: (s) => o.ready.push(s), onText: (t) => o.text.push(t), onEnd: (...a) => o.end.push(a) }); return o; };

describe('listening', () => {
    it('one piece: every guess; many pieces: joined; nothing: nothing', () => {
        expect(heard([piece(' how much  diesel ', 'how much these all', 'how much diesel')])).toEqual(['how much diesel', 'how much these all']);
        expect(heard([piece('இன்னைக்கு'), piece('எத்தனை போர்')])).toEqual(['இன்னைக்கு எத்தனை போர்']);
        expect(heard([])).toEqual([]); expect(heard(null)).toEqual([]); expect(heard([piece('')])).toEqual([]);
    });
    it('hears in the language that was picked and gives the words once', () => {
        const o = run('ta'); expect(rec.lang).toBe('ta-IN'); expect(rec.interimResults).toBe(true);
        rec.onresult({ results: [piece('டீசல்')] }); rec.onresult({ results: [piece('டீசல் எவ்வளவு')] }); rec.onend(); rec.onend();
        expect(o.text).toEqual(['டீசல்', 'டீசல் எவ்வளவு']); expect(o.end).toEqual([[['டீசல் எவ்வளவு'], '']]);
        run('en'); expect(rec.lang).toBe('en-IN');
        for (const [k, name, code] of TONGUES) { run(k); expect(rec.lang).toBe(code); expect(code).toBe(`${k}-IN`); expect(nameOf(k)).toBe(name); }
    });
    it('stops by itself when the person is quiet, also when the phone never says that it ended', () => {
        const o = run(); rec.onresult({ results: [piece('cash')] }); vi.advanceTimersByTime(2600); expect(rec.did).toEqual(['start', 'stop']); expect(o.end).toEqual([]);
        vi.advanceTimersByTime(1300); expect(o.end).toEqual([[['cash'], '']]);
        const q = run(); rec.onstart(); vi.advanceTimersByTime(12000); expect(q.end).toEqual([[[], 'quiet']]);
        const asks = run(); vi.advanceTimersByTime(30000); expect(rec.did).toEqual(['start']); expect(asks.end).toEqual([]); rec.onstart(); vi.advanceTimersByTime(8000); expect(rec.did).toEqual(['start']); vi.advanceTimersByTime(2500); expect(asks.end).toEqual([[[], 'quiet']]); // "Allow the microphone?" stood there for 30 seconds
    });
    it('iPhone: its own service is never started (it hears once, then the microphone is dead); it is recorded instead', () => {
        setup(Fake, true, 'Apple Computer, Inc.'); expect(byServer()).toBe(false); rec = null; // no recorder at all: only then its own one is tried
        run('ta'); expect(rec.did).toEqual(['start']);
        recorder(); rec = null; expect(byServer()).toBe(true); const o = run('ta'); expect(rec).toBe(null); o.ear.drop();
        expect(whyOf('NotAllowedError')).toBe('blocked'); expect(SAYS.blocked).toMatch(/choose Allow/);
    });
    it('a phone whose service does not know the language: the same tap goes on, recorded; Android with a good service is left alone', async () => {
        recorder(); expect(byServer()).toBe(false);
        const o = run('ml'); rec.onerror({ error: 'language-not-supported' }); rec.onend(); await vi.advanceTimersByTimeAsync(1);
        expect(o.end).toEqual([]); expect(o.ready).toEqual([true]); expect(byServer()).toBe(false); o.ear.drop();
        const n = run('ta'); rec.onerror({ error: 'service-not-allowed' }); await vi.advanceTimersByTimeAsync(1); expect(n.ready).toEqual([true]); n.ear.drop();
        expect(byServer()).toBe(true); // it said that it cannot: not tried again
    });
    it('no language known: it is recorded, Google finds the language; the phone\'s own service is not started', async () => {
        vi.resetModules(); const v = await import('../src/features/ask/askVoice.js'); setup(); recorder(); rec = null; expect(v.canFind()).toBe(true); expect(v.hasOwn()).toBe(true);
        const ready = []; const ear = v.listen({ lang: '', onReady: (s) => ready.push(s), onText() {}, onEnd() {} }); await vi.advanceTimersByTimeAsync(1); expect(rec).toBe(null); expect(ready).toEqual([true]); ear.drop();
        setup(); expect(v.canFind()).toBe(false); // it cannot record
    });
    it('the language is seen from the letters; one or two English words say nothing', () => {
        for (const [q, l] of [['டீசல் எவ்வளவு இருக்கு', 'ta'], ['इस महीने कितना', 'hi'], ['ఈ నెల ఎంత', 'te'], ['ಈ ತಿಂಗಳು', 'kn'], ['ഈ മാസം', 'ml'], ['How much diesel is left?', 'en'], ['rig 1 la டீசல்', 'ta'], ['cash', ''], ['diesel stock', ''], ['500', ''], ['', ''], [undefined, '']]) expect(heardIn(q), String(q)).toBe(l);
    });
    it('dropped: nothing comes any more', () => {
        const o = run(); rec.onresult({ results: [piece('cash')] }); o.ear.drop(); rec.onresult({ results: [piece('cash in hand')] }); rec.onend(); vi.advanceTimersByTime(20000);
        expect(rec.did).toEqual(['start', 'abort']); expect(o.text).toEqual(['cash']); expect(o.end).toEqual([]);
    });
    it('every trouble has its own words; none leaves it hanging', () => {
        for (const [error, why] of [['not-allowed', 'denied'], ['network', 'signal'], ['service-not-allowed', 'none'], ['language-not-supported', 'lang'], ['something-new', 'none']]) { const o = run(); rec.onerror({ error }); rec.onend(); expect(o.end, error).toEqual([[[], why]]); expect(SAYS[why]).toBeTruthy(); }
        const o = run(); rec.onerror({ error: 'no-speech' }); rec.onend(); expect(o.end).toEqual([[[], 'quiet']]); expect(whyOf('aborted')).toBe('quiet');
        setup(null); const n = run(); vi.advanceTimersByTime(1); expect(n.end).toEqual([[[], 'none']]);
        setup(Fake, false); const s = run(); vi.advanceTimersByTime(1); expect(s.end).toEqual([[[], 'signal']]);
        setup(class { start() { throw new Error('busy'); } }); const t = run(); vi.advanceTimersByTime(1); expect(t.end).toEqual([[[], 'none']]);
    });
});

const know = { today: '2026-12-30', rigs: [{ id: '1', name: 'Rig 1' }, { id: '2', name: 'Rig 2' }], people: [{ name: 'Murugan' }, { name: 'Ravi Kumar' }, { name: 'Selvam' }], places: [{ name: 'Velur' }] };
const SPOKEN = { // English words in Tamil letters: that is how a phone writes a Tamil voice
    work: ['இன்னைக்கு எத்தனை போர்', 'ரிக் டூ இந்த மாதம் எவ்வளவு அடி', 'How many bores today?'], due: ['யார் பணம் தரணும்', 'Who has to pay me?', 'Who has the biggest balance'],
    diesel: ['டீசல் எவ்வளவு இருக்கிறது', 'How much diesel is left?'], cash: ['கேஷ் இன் ஹேண்ட்', 'கேஷ் எவ்வளவு இருக்கு'], profit: ['இந்த மாதம் ராபிட் எவ்வளவு', 'இந்த மாசம் ப்ராஃபிட் எவ்வளவு', 'ப்ரோஃபிட் எவ்வளவு'],
    pipes: ['செவன் இன்ச் பைப் எத்தனை இருக்கு', 'கேசிங் பைப் ஸ்டாக் எவ்வளவு'], got: ['இன்னைக்கு கலெக்ஷன் எவ்வளவு'], booking: ['நாளைக்கு புக்கிங் இருக்கா', "Tomorrow's bookings"], bits: ['பிட் எத்தனை அடி ஓடி இருக்கு'],
    hammers: ['ஹேமர் எத்தனை அடி'], lastbill: ['லாஸ்ட் பில் காட்டு'], person: ['முருகன் பேலன்ஸ் எவ்வளவு', 'ரவிகுமார் எவ்வளவு கொடுக்கணும்'], compare: ['போன மாசத்தோட இந்த மாசம் எப்படி'], enough: ['டீசல் போதுமா'], why: ['ஏன் லாபம் கம்மியா இருக்கு']
};
describe('a spoken question is understood', () => {
    it.each(Object.entries(SPOKEN))('%s', (id, list) => { for (const q of list) { const u = understand(q, know); expect([u.id, u.sure], q).toEqual([id, true]); } });
    it('a depth said in words', () => {
        for (const [q, feet] of [['அறுநூறு அடி போர் எவ்வளவு', 600], ['ஆயிரம் அடி போர் எவ்வளவு', 1000], ['ஆயிரத்து இருநூறு அடி போர் எவ்வளவு', 1200], ['தொள்ளாயிரம் அடி போர் எவ்வளவு', 900], ['600 அடி போர் எவ்வளவு ஆகும்', 600]]) { const u = understand(q, know); expect([u.id, u.feet], q).toEqual(['price', feet]); }
    });
});
