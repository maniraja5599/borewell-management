// Speaking to Chittu (owner, 30 Dec 2026: "cannot talk to Chittu by voice"). The voice service of the phone (Google in Chrome,
// Apple in Safari) turns the voice into words; the words are then read like typed ones. Nothing is recorded or kept by us.
// It needs internet. Apple's service knows no Tamil (checked on iOS 27.3: ta-IN = "service-not-allowed" at once, en-IN listens): an iPhone
// says so and offers English. It is tried every time, so the day Apple adds a language it works by itself.
import { storage } from '../../data/storage.js';

export const TONGUES = [['ta', 'Tamil', 'ta-IN'], ['en', 'English', 'en-IN'], ['kn', 'Kannada', 'kn-IN'], ['hi', 'Hindi', 'hi-IN'], ['te', 'Telugu', 'te-IN'], ['ml', 'Malayalam', 'ml-IN']];
export const nameOf = (k) => TONGUES.find(([x]) => x === k)?.[1] || '';
const KEY = 'drillrig_ask_voice'; // the language this phone speaks (asked once), and the one before it: "te,en"
const QUIET_MS = 2500; // no new word for this long: it stops, the words wait for OK
const FIRST_MS = 9000; // nothing said at all
const END_MS = 1200; // Safari sometimes never says that it stopped
const LET_MS = 4000; // an iPhone may take this long to end by itself
const OK_MS = 600; // and is not waited for: the words are there

const kept = () => { try { return String(storage.getRaw(KEY) || '').split(',').filter(nameOf); } catch { return []; } };
export const tongue = () => kept()[0] || '';
export const setTongue = (k) => { try { storage.setRaw(KEY, [k, ...kept().filter((x) => x !== k)].slice(0, 2).join(',')); } catch { /* asked again next time */ } };
/** The two offered while listening: the one spoken now, and the one before it (else English, or Tamil). */
export const twoTongues = () => { const [now, was] = kept(); return now ? [now, was || (now === 'en' ? 'ta' : 'en')] : []; };

/** What went wrong, said to the person. */
export const SAYS = {
    quiet: 'I did not hear anything. Tap the microphone and speak.',
    denied: 'The microphone is not allowed. Allow Microphone in the phone settings, or use the one on your keyboard.',
    signal: 'Voice needs internet. Please type your question, I answer without signal too.',
    none: 'Voice does not work here. Tap the microphone on your keyboard and speak.',
    lang: 'This phone cannot hear this language yet. Try the other one.',
    apple: 'iPhone cannot hear {} yet. Speak in English, or type in {}.',
    off: 'Voice is off on this phone. Turn on Dictation: Settings, General, Keyboard.'
};
const apple = () => /^Apple/.test(navigator.vendor || ''); // every browser on an iPhone
export const whyOf = (error, lang = '') => (error === 'service-not-allowed' && apple() ? (lang && lang !== 'en' ? 'apple' : 'off') : { 'no-speech': 'quiet', 'not-allowed': 'denied', 'audio-capture': 'denied', network: 'signal', 'language-not-supported': 'lang', aborted: 'quiet' }[error] || 'none');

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
    let over = false; let last = []; let bad = ''; let timer = 0; let rec = null; let ended = false;
    const finish = () => { if (over) return; over = true; clearTimeout(timer); onEnd(last, last.length ? '' : bad || 'quiet'); };
    const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const cut = () => { try { rec?.abort(); } catch { /* it had stopped */ } };
    // iOS 27: a session that is cut with stop() leaves the next one deaf for a minute (WebKit bug 321436). There it ends by itself;
    // only when it does not, it is cut, so the microphone never stays on.
    const stop = () => { if (over) return; if (apple()) setTimeout(() => { if (!ended) cut(); }, LET_MS); else { try { rec?.stop(); } catch { /* it had stopped */ } } after(apple() ? OK_MS : END_MS, finish); };
    const drop = () => { if (over) return; over = true; clearTimeout(timer); cut(); };
    if (!Service || navigator.onLine === false) { bad = Service ? 'signal' : 'none'; setTimeout(finish); return { stop, drop }; }
    try {
        rec = new Service();
        rec.lang = TONGUES.find(([k]) => k === lang)?.[2] || 'en-IN';
        rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 3;
        rec.onresult = (e) => { if (over) return; const now = heard(e.results); if (!now.length) return; last = now; onText(now[0]); after(QUIET_MS, stop); };
        rec.onerror = (e) => { bad = whyOf(e.error, lang); if (bad !== 'quiet') finish(); };
        rec.onend = () => { ended = true; finish(); };
        rec.start();
        after(FIRST_MS, stop);
    } catch { bad = 'none'; setTimeout(finish); }
    return { stop, drop };
}
