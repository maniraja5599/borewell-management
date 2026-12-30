// Speaking to Chittu (src/features/ask/askVoice.js): how the voice service of the phone is used, what is said when it does not
// work, and that a question written the way a phone writes a voice is understood.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SAYS, TONGUES, heard, listen, nameOf, whyOf } from '../src/features/ask/askVoice.js';
import { understand } from '../src/features/ask/askMath.js';

const piece = (...ways) => Object.assign(ways.map((transcript) => ({ transcript })), { isFinal: true });
let rec;
class Fake { constructor() { rec = this; this.did = []; } start() { this.did.push('start'); } stop() { this.did.push('stop'); } abort() { this.did.push('abort'); } }
const setup = (service = Fake, onLine = true, vendor = 'Google Inc.') => { vi.stubGlobal('window', { webkitSpeechRecognition: service }); vi.stubGlobal('navigator', { onLine, vendor }); };
beforeEach(() => { vi.useFakeTimers(); setup(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const run = (lang = 'ta') => { const o = { text: [], end: [] }; o.ear = listen({ lang, onText: (t) => o.text.push(t), onEnd: (...a) => o.end.push(a) }); return o; };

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
        const q = run(); vi.advanceTimersByTime(12000); expect(q.end).toEqual([[[], 'quiet']]);
    });
    it('iPhone: Tamil is not known there, English with voice off says how to turn it on', () => {
        setup(Fake, true, 'Apple Computer, Inc.');
        for (const [lang, why] of [['ta', 'apple'], ['te', 'apple'], ['en', 'off']]) { const o = run(lang); rec.onerror({ error: 'service-not-allowed' }); rec.onend(); expect(o.end, lang).toEqual([[[], why]]); expect(SAYS[why]).toBeTruthy(); }
    });
    it('iPhone: it is not cut with stop(), it ends by itself; if it does not, the microphone is let go', () => {
        setup(Fake, true, 'Apple Computer, Inc.');
        const o = run('en'); rec.onresult({ results: [piece('cash')] }); o.ear.stop(); vi.advanceTimersByTime(1300); expect(o.end).toEqual([[['cash'], '']]); expect(rec.did).toEqual(['start']); rec.onend(); vi.advanceTimersByTime(9000); expect(rec.did).toEqual(['start']); expect(o.end.length).toBe(1);
        const s = run('en'); rec.onresult({ results: [piece('cash')] }); s.ear.stop(); vi.advanceTimersByTime(4100); expect(rec.did).toEqual(['start', 'abort']);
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
