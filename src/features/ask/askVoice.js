// Speaking to Chittu (owner, 30 Dec 2026: "cannot talk to Chittu by voice"). The voice service of the phone (Google in Chrome,
// Apple in Safari) turns the voice into words; the words are then read like typed ones. Nothing is recorded or kept by us.
// It needs internet. An iPhone app opened from the Home screen has no voice service: there it says to use the keyboard's microphone.
import { storage } from '../../data/storage.js';

export const TONGUES = [['ta', 'Tamil', 'ta-IN'], ['en', 'English', 'en-IN']];
const KEY = 'drillrig_ask_voice'; // the language this phone speaks: asked once
const QUIET_MS = 2500; // no new word for this long: it stops, the words wait for OK
const FIRST_MS = 9000; // nothing said at all
const END_MS = 1200; // Safari sometimes never says that it stopped

export const tongue = () => { try { const v = storage.getRaw(KEY); return TONGUES.some(([k]) => k === v) ? v : ''; } catch { return ''; } };
export const setTongue = (k) => { try { storage.setRaw(KEY, k); } catch { /* asked again next time */ } };

/** What went wrong, said to the person. */
export const SAYS = {
    quiet: 'I did not hear anything. Tap the microphone and speak.',
    denied: 'The microphone is not allowed. Allow Microphone in the phone settings, or use the one on your keyboard.',
    signal: 'Voice needs internet. Please type your question, I answer without signal too.',
    none: 'Voice does not work here. Tap the microphone on your keyboard and speak.',
    lang: 'This phone cannot hear this language yet. Try the other one.'
};
export const whyOf = (error) => ({ 'no-speech': 'quiet', 'not-allowed': 'denied', 'audio-capture': 'denied', network: 'signal', 'language-not-supported': 'lang', aborted: 'quiet' }[error] || 'none');

/** All the ways the service heard it, best first (pure). One piece: its other guesses too. Many pieces: joined. */
export function heard(results) {
    const list = [...(results || [])].filter((r) => r && r.length);
    if (!list.length) return [];
    const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const all = list.length === 1 ? [...list[0]].map((a) => tidy(a.transcript)) : [tidy(list.map((r) => r[0].transcript).join(' '))];
    return [...new Set(all)].filter(Boolean);
}

/** Listen once. onText(words so far); onEnd(guesses, why): why is '' when something was heard. stop() = that was all, drop() = forget it. */
export function listen({ lang, onText, onEnd }) {
    const Service = window.SpeechRecognition || window.webkitSpeechRecognition;
    let over = false; let last = []; let bad = ''; let timer = 0; let rec = null;
    const finish = () => { if (over) return; over = true; clearTimeout(timer); onEnd(last, last.length ? '' : bad || 'quiet'); };
    const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const stop = () => { if (over) return; try { rec?.stop(); } catch { /* it had stopped */ } after(END_MS, finish); };
    const drop = () => { if (over) return; over = true; clearTimeout(timer); try { rec?.abort(); } catch { /* it had stopped */ } };
    if (!Service || navigator.onLine === false) { bad = Service ? 'signal' : 'none'; setTimeout(finish); return { stop, drop }; }
    try {
        rec = new Service();
        rec.lang = TONGUES.find(([k]) => k === lang)?.[2] || 'en-IN';
        rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 3;
        rec.onresult = (e) => { if (over) return; const now = heard(e.results); if (!now.length) return; last = now; onText(now[0]); after(QUIET_MS, stop); };
        rec.onerror = (e) => { bad = whyOf(e.error); if (bad !== 'quiet') finish(); };
        rec.onend = finish;
        rec.start();
        after(FIRST_MS, stop);
    } catch { bad = 'none'; setTimeout(finish); }
    return { stop, drop };
}
