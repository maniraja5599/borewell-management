// Chittu answers aloud: the human voice first, then the phone's own voice (owner, 30 Dec 2026).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bestVoice, spoken, voiceLang } from '../src/features/ask/askSpeak.js';

const human = vi.hoisted(() => ({ on: false, calls: [], stops: 0, taps: 0 }));
vi.mock('../src/features/ask/askHuman.js', () => ({ canHuman: () => human.on, openPlayer: () => { human.taps++; }, sayHuman: (text, lang, f) => { human.calls.push({ text, lang, ...f }); return () => { human.stops++; }; } }));

describe('how an answer is said', () => {
    it('money, feet and litres in words, no commas inside a number, no signs', () => {
        expect(spoken('7 people have to pay ₹6,03,600')).toBe('7 people have to pay 603600 rupees');
        expect(spoken('Feet: 820 ft more, 550 L filled · 5 bores')).toBe('Feet: 820 feet more, 550 litres filled 5 bores');
        expect(spoken('பாக்கி ₹82,500', 'ta')).toBe('பாக்கி 82500 ரூபாய்');
        expect(spoken('Profit -₹1,200')).toBe('Profit minus 1200 rupees');
        expect(spoken('Hammer “Mission” ✅ is fine')).toBe('Hammer Mission is fine');
        expect(spoken(null)).toBe('');
    });
    it('Tanglish goes to the Tamil voice, an unknown language to English', () => {
        expect([voiceLang('tl'), voiceLang('ta'), voiceLang('ml'), voiceLang('other'), voiceLang('')]).toEqual(['ta', 'ta', 'ml', 'en', 'en']);
    });
    it('the best voice: natural and Indian first, never another language', () => {
        const v = (name, lang, localService = true) => ({ name, lang, localService, voiceURI: name });
        const l = [v('Samantha', 'en-US'), v('Rishi', 'en-IN'), v('Rishi (Enhanced)', 'en-IN'), v('Vani', 'ta-IN'), v('Tamil net', 'ta_IN', false)];
        expect(bestVoice(l, 'en').name).toBe('Rishi (Enhanced)'); expect(bestVoice(l, 'ta').name).toBe('Vani'); expect(bestVoice(l, 'kn')).toBe(null); expect(bestVoice(null, 'en')).toBe(null);
    });
});

describe('speaking', () => {
    let said; let voices;
    beforeEach(() => { Object.assign(human, { on: false, calls: [], stops: 0, taps: 0 }); vi.resetModules(); vi.useFakeTimers(); said = []; voices = [{ name: 'Vani', lang: 'ta-IN', localService: true }];
        vi.stubGlobal('window', { SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } }, speechSynthesis: { getVoices: () => voices, speak: (u) => said.push(u), cancel: vi.fn(), resume: () => {} } }); });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
    it('says it, tells the end once; a new one stops the old one', async () => {
        const m = await import('../src/features/ask/askSpeak.js'); const one = vi.fn(); const two = vi.fn();
        m.say('பாக்கி ₹500', 'tl', { onEnd: one }); expect(said[0]).toMatchObject({ text: 'பாக்கி 500 ரூபாய்', lang: 'ta-IN' });
        m.say('சரி', 'ta', { onEnd: two }); expect(one).toHaveBeenCalledTimes(1); said[0].onend(); expect(one).toHaveBeenCalledTimes(1);
        said[1].onend(); expect(two).toHaveBeenCalledTimes(1); m.hushVoice(); expect(two).toHaveBeenCalledTimes(1);
    });
    it('no voice for the language: quiet; a list that is still empty: the phone chooses', async () => {
        const m = await import('../src/features/ask/askSpeak.js');
        const end = vi.fn(); const start = vi.fn(); m.say('hello', 'en', { onEnd: end, onStart: start }); expect(end).toHaveBeenCalledWith('none'); expect(start).not.toHaveBeenCalled(); expect(said.length).toBe(0); voices = []; m.say('hello', 'en', { onStart: start }); expect(start).toHaveBeenCalledTimes(1); expect(said[0].lang).toBe('en-IN');
    });
    it('a phone that never says "finished" does not hang', async () => {
        const m = await import('../src/features/ask/askSpeak.js'); const end = vi.fn(); m.say('சரி', 'ta', { onEnd: end }); vi.advanceTimersByTime(20000); expect(end).toHaveBeenCalledTimes(1);
    });
    it('the human voice first: the words without signs, the start when the sound begins, quiet of the phone', async () => {
        human.on = true; const m = await import('../src/features/ask/askSpeak.js'); const start = vi.fn(); const end = vi.fn(); m.say('பாக்கி ₹82,500', 'tl', { onStart: start, onEnd: end, tap: true });
        expect(human.calls[0]).toMatchObject({ text: 'பாக்கி எம்பத்தி ரெண்டாயிரத்து ஐநூறு ரூபா', lang: 'ta' }); expect(human.taps).toBe(1); expect(start).not.toHaveBeenCalled(); human.calls[0].onStart(); expect(start).toHaveBeenCalledTimes(1);
        human.calls[0].onEnd(); expect(end).toHaveBeenCalledWith(''); expect(said.length).toBe(0);
    });
    it('no human voice now: the phone says it; no voice there either: it tells so once', async () => {
        human.on = true; const m = await import('../src/features/ask/askSpeak.js'); const end = vi.fn(); m.say('சரி', 'ta', { onEnd: end }); human.calls[0].onFail(); expect(said[0].text).toBe('சரி'); said[0].onend(); expect(end).toHaveBeenCalledTimes(1);
        const none = vi.fn(); m.say('hello', 'en', { onEnd: none }); human.calls[1].onFail(); expect(none.mock.calls).toEqual([['none']]);
    });
    it('stopped, or a new one, while the sound is on its way: the old one never comes back', async () => {
        human.on = true; const m = await import('../src/features/ask/askSpeak.js'); const end = vi.fn(); m.say('ஒன்று', 'ta', { onEnd: end }); m.hushVoice(); expect(human.stops).toBe(1); expect(end).toHaveBeenCalledTimes(1); human.calls[0].onFail(); expect(said.length).toBe(0); expect(end).toHaveBeenCalledTimes(1);
    });
});
