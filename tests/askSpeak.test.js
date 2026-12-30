// Chittu answers aloud with the phone's own voice (owner, 30 Dec 2026).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bestVoice, spoken, voiceLang } from '../src/features/ask/askSpeak.js';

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
    beforeEach(() => { vi.resetModules(); vi.useFakeTimers(); said = []; voices = [{ name: 'Vani', lang: 'ta-IN', localService: true }];
        vi.stubGlobal('window', { SpeechSynthesisUtterance: class { constructor(t) { this.text = t; } }, speechSynthesis: { getVoices: () => voices, speak: (u) => said.push(u), cancel: vi.fn(), resume: () => {} } }); });
    afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
    it('says it, tells the end once; a new one stops the old one', async () => {
        const m = await import('../src/features/ask/askSpeak.js'); const one = vi.fn(); const two = vi.fn();
        expect(m.say('பாக்கி ₹500', 'tl', one)).toBe(''); expect(said[0]).toMatchObject({ text: 'பாக்கி 500 ரூபாய்', lang: 'ta-IN' });
        m.say('சரி', 'ta', two); expect(one).toHaveBeenCalledTimes(1); said[0].onend(); expect(one).toHaveBeenCalledTimes(1);
        said[1].onend(); expect(two).toHaveBeenCalledTimes(1); m.hushVoice(); expect(two).toHaveBeenCalledTimes(1);
    });
    it('no voice for the language: quiet; a list that is still empty: the phone chooses', async () => {
        const m = await import('../src/features/ask/askSpeak.js');
        expect(m.say('hello', 'en')).toBe('none'); expect(said.length).toBe(0); voices = []; expect(m.say('hello', 'en')).toBe(''); expect(said[0].lang).toBe('en-IN');
    });
    it('a phone that never says "finished" does not hang', async () => {
        const m = await import('../src/features/ask/askSpeak.js'); const end = vi.fn(); m.say('சரி', 'ta', end); vi.advanceTimersByTime(20000); expect(end).toHaveBeenCalledTimes(1);
    });
});
