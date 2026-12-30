// How Chittu's human voice talks: supabase/functions/drillrig-say/pace.ts and src/features/ask/tamilNumbers.js (owner, 30 Dec 2026).
import { describe, expect, it } from 'vitest';
import { RATE, VOICE, paced } from '../supabase/functions/drillrig-say/pace.ts';
import { HIGHER, chirp, toBird, wav } from '../src/features/ask/birdVoice.js';
import { asTamilSays, tamilNumber } from '../src/features/ask/tamilNumbers.js';

describe('the pace', () => {
    it('the sentences run on, every third one ends; a question stays; no pause marks', () => {
        expect(paced('வணக்கம் ரவி! ரெண்டு போர் முடிஞ்சது. பாக்கி இல்ல.')).toBe('வணக்கம் ரவி, ரெண்டு போர் முடிஞ்சது, பாக்கி இல்ல.');
        expect(paced('a. b. c. d. e.')).toBe('a, b, c. d, e.');
        expect(paced('Is it so?. Yes ,  he paid...')).toBe('Is it so? Yes, he paid.'); expect(paced('ठीक है। . नकद')).toBe('ठीक है, नकद');
        expect(paced('Ravi [pause long] owes 7.5')).toBe('Ravi pause long owes 7.5'); expect(paced(null)).toBe('');
    });
    it('the voice the owner picked, not slower than a person', () => { expect(VOICE).toBe('Aoede'); expect(RATE * HIGHER).toBeGreaterThan(1.1); expect(RATE * HIGHER).toBeLessThan(1.25); });
});
describe('the small bird', () => {
    const rate = 8000; const tone = (hz, sec, loud = 0.3) => Float32Array.from({ length: sec * rate }, (_, i) => loud * Math.sin(2 * Math.PI * hz * i / rate));
    const turns = (a) => { let n = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) n++; return n / (a.length / rate); };
    it('a chirp first, then the voice: 1.3 times higher, the quiet start gone, loud enough, never too loud', () => {
        const quiet = new Float32Array(rate * 0.3); const voice = tone(230, 2); const all = new Float32Array(quiet.length + voice.length); all.set(voice, quiet.length);
        const out = toBird(all, rate); const c = chirp(rate).length; const said = out.slice(c + 400);
        expect(turns(said)).toBeGreaterThan(290); expect(turns(said)).toBeLessThan(306); expect(out.length / rate).toBeCloseTo(0.33 + 2.03 / 1.3, 1);
        const top = Math.max(...out.map(Math.abs)); expect(top).toBeGreaterThan(0.8); expect(top).toBeLessThanOrEqual(0.9); expect(Math.max(...out.slice(0, c).map(Math.abs))).toBeGreaterThan(0.2);
    });
    it('an empty sound gives nothing', () => { expect(toBird(new Float32Array(4000), rate)).toBe(null); });
    it('a real WAV file', async () => { const b = wav(tone(100, 0.1), rate); const v = new DataView(await b.arrayBuffer()); expect([b.type, b.size, v.getUint32(24, true), v.getUint16(34, true)]).toEqual(['audio/wav', 44 + 1600, 8000, 16]); });
});
describe('numbers as people say them in Tamil', () => {
    it('one by one', () => {
        const t = { 0: 'பூஜ்யம்', 9: 'ஒம்பது', 21: 'இருபத்தொண்ணு', 22: 'இருபத்தி ரெண்டு', 36: 'முப்பத்தாறு', 45: 'நாப்பத்தஞ்சு', 58: 'அம்பத்தெட்டு', 87: 'எம்பத்தேழு', 90: 'தொண்ணூறு', 95: 'தொண்ணூத்தஞ்சு', 99: 'தொண்ணூத்தொம்பது',
            100: 'நூறு', 160: 'நூத்தி அறுபது', 820: 'எண்ணூத்தி இருபது', 950: 'தொள்ளாயிரத்தி அம்பது', 1000: 'ஆயிரம்', 1240: 'ஆயிரத்து இருநூத்தி நாப்பது', 2000: 'ரெண்டாயிரம்', 3500: 'மூவாயிரத்து ஐநூறு', 10000: 'பத்தாயிரம்', 11000: 'பதினோராயிரம்',
            21000: 'இருபத்தோராயிரம்', 40000: 'நாப்பதாயிரம்', 45000: 'நாப்பத்தஞ்சாயிரம்', 90000: 'தொண்ணூறாயிரம்', 100000: 'ஒரு லட்சம்', 603600: 'ஆறு லட்சத்து மூவாயிரத்து அறுநூறு', 10000000: 'ஒரு கோடி', 25000000: 'ரெண்டு கோடியே அம்பது லட்சம்' };
        for (const [n, w] of Object.entries(t)) expect(tamilNumber(Number(n))).toBe(w);
    });
    it('every number up to a lakh gives words, never a hole', () => { for (let n = 0; n < 100000; n += 7) expect(tamilNumber(n)).toMatch(/^[஀-௿ ]+$/); });
    it('in a sentence', () => {
        expect(asTamilSays('முருகன் 45000 ரூபாய் தரணும்.')).toBe('முருகன் நாப்பத்தஞ்சாயிரம் ரூபா தரணும்.');
        expect(asTamilSays('1 போர், 7.5 இன்ச், 6.25 அடி, 1.5 மணி')).toBe('ஒரு போர், ஏழரை இன்ச், ஆறு புள்ளி ரெண்டு அஞ்சு அடி, ஒண்ணரை மணி');
        expect(asTamilSays('மொத்தம் 1. சரி')).toBe('மொத்தம் ஒண்ணு. சரி');
    });
    it('dates, times and bill numbers are left to the voice', () => { for (const t of ['2026-12-30', 'பில் 26-27/104', '10:30 மணி', '30/12/2026']) expect(asTamilSays(t)).toBe(t); });
});
