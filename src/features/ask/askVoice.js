// Speaking to Chittu (owner, 30 Dec 2026: "cannot talk to Chittu by voice"). The voice service of the phone (Google in Chrome) turns the
// voice into words; the words are then read like typed ones. On an iPhone, and where the phone has no such service or it does not know
// the language, askHear.js records the question and Google writes it down through our server. We keep no voice. It needs internet.
// Nobody is asked for a language (owner, 30 Dec 2026): Google finds it from the recording. The phone's own service is quicker but must be
// told one: it gets the language heard last on this phone. Not understood: it is said once more, recorded, and Google finds the language.
import { storage } from '../../data/storage.js';
import { canRecord, record } from './askHear.js';

export const TONGUES = [['ta', 'Tamil', 'ta-IN'], ['en', 'English', 'en-IN'], ['kn', 'Kannada', 'kn-IN'], ['hi', 'Hindi', 'hi-IN'], ['te', 'Telugu', 'te-IN'], ['ml', 'Malayalam', 'ml-IN']];
export const nameOf = (k) => TONGUES.find(([x]) => x === k)?.[1] || '';
const KEY = 'drillrig_ask_voice'; // the language heard last on this phone
const QUIET_MS = 2500; // no new word for this long: it stops, the words wait for OK
const FIRST_MS = 9000; // nothing said at all
const ASK_MS = 60000; // the phone is asking "Allow the microphone?": that time is theirs
const END_MS = 1200; // Safari sometimes never says that it stopped

export const tongue = () => { try { return String(storage.getRaw(KEY) || '').split(',').find(nameOf) || ''; } catch { return ''; } };
export const setTongue = (k) => { try { if (nameOf(k)) storage.setRaw(KEY, k); } catch { /* found again next time */ } };
const LETTERS = [['ta', /[\u0B80-\u0BFF]/g], ['hi', /[\u0900-\u097F]/g], ['te', /[\u0C00-\u0C7F]/g], ['kn', /[\u0C80-\u0CFF]/g], ['ml', /[\u0D00-\u0D7F]/g], ['en', /[a-z]/gi]];
/** The language of words written down from a voice, by their letters (pure). One or two English words alone ("cash", "diesel stock") are said in every language: ''. */
export function heardIn(text) {
    const n = LETTERS.map(([k, re]) => [k, (String(text || '').match(re) || []).length]); const own = n.slice(0, 5).sort((a, b) => b[1] - a[1])[0];
    if (own[1] > 1) return own[0];
    return String(text || '').trim().split(/\s+/).length > 2 && n[5][1] > 5 ? 'en' : '';
}

/** What went wrong, said to the person. */
export const SAYS = {
    quiet: 'I did not hear anything. Tap the microphone and speak.',
    stuck: 'The microphone gives no sound. Close the app fully, open it again and tap the microphone.',
    blocked: 'The microphone is not allowed. Close the app fully, open it again, tap the microphone and choose Allow.',
    denied: 'The microphone is not allowed. Allow Microphone in the phone settings, or use the one on your keyboard.',
    signal: 'Voice needs internet. Please type your question, I answer without signal too.',
    sign: 'Sign in to speak to me on this phone. You can type your question.',
    full: 'Speaking is used up for today on this phone. Please type your question.',
    none: 'Voice does not work here. Tap the microphone on your keyboard and speak.',
    lang: 'This phone cannot hear this language yet. Try the other one.'
};
const apple = () => /^Apple/.test(navigator.vendor || ''); // every browser on an iPhone
/** The voice goes to Google through our server here: said under the question while it listens. */
export const byServer = () => canRecord() && (apple() || noService || !(window.SpeechRecognition || window.webkitSpeechRecognition));
/** Google can find the language: this phone can record, and today's part is not used up. */
export const canFind = () => canRecord() && !usedUp && navigator.onLine !== false;
/** The phone's own service can be used, once it knows the language. */
export const hasOwn = () => !apple() && !noService && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
export const whyOf = (error) => ({ 'no-speech': 'quiet', 'not-allowed': apple() ? 'blocked' : 'denied', 'audio-capture': 'denied', network: 'signal', 'language-not-supported': 'lang', aborted: 'quiet', NotAllowedError: apple() ? 'blocked' : 'denied', NotFoundError: 'denied', NotReadableError: 'stuck' }[error] || 'none');

/** All the ways the service heard it, best first (pure). One piece: its other guesses too. Many pieces: joined. */
export function heard(results) {
    const list = [...(results || [])].filter((r) => r && r.length);
    if (!list.length) return [];
    const tidy = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    const all = list.length === 1 ? [...list[0]].map((a) => tidy(a.transcript)) : [tidy(list.map((r) => r[0].transcript).join(' '))];
    return [...new Set(all)].filter(Boolean);
}

let usedUp = false; // the server said that today's part is used up: not asked again until the app is opened next time
let noService = false; // this phone's own service said that it cannot: not tried again until the app is opened next time

/** Listen once. lang '' = any language, Google finds it. onReady(server) = it listens now, server = our server gets the voice; onText(words so far); onBusy() = it is being written down; onEnd(guesses, why, server): why is '' when something was heard, server = our server wrote it down. stop() = that was all, drop() = forget it. */
export function listen({ lang, onText, onEnd, onReady = () => {}, onBusy }) {
    const Service = window.SpeechRecognition || window.webkitSpeechRecognition;
    let over = false; let last = []; let bad = ''; let timer = 0; let rec = null;
    const finish = () => { if (over) return; over = true; clearTimeout(timer); onEnd(last, last.length ? '' : bad || 'quiet'); };
    const after = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
    const cut = () => { try { rec?.abort(); } catch { /* it had stopped */ } };
    const own = () => record({ lang: 'auto', onEnd: (list, why) => { if (why === 'full') usedUp = true; setTongue(heardIn(list[0])); onEnd(list, why, true); }, onReady: () => onReady(true), onBusy, whyMic: whyOf });
    let mine = null; // the recording, once the phone's service has said no
    const stop = () => { if (mine) { mine.stop(); return; } if (over) return; try { rec?.stop(); } catch { /* it had stopped */ } after(END_MS, finish); };
    const drop = () => { if (mine) { mine.drop(); return; } if (over) return; over = true; clearTimeout(timer); cut(); };
    if (navigator.onLine === false || (!Service && !canRecord())) { bad = navigator.onLine === false ? 'signal' : 'none'; setTimeout(finish); return { stop, drop }; }
    if (byServer() || (!lang && canRecord())) return own();
    try {
        rec = new Service();
        rec.lang = TONGUES.find(([k]) => k === lang)?.[2] || 'en-IN';
        rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 3;
        rec.onresult = (e) => { if (over) return; const now = heard(e.results); if (!now.length) return; last = now; onText(now[0]); after(QUIET_MS, stop); };
        rec.onerror = (e) => {
            if (over) return;
            bad = whyOf(e.error);
            if (['none', 'lang'].includes(bad) && !last.length && canRecord()) { over = true; clearTimeout(timer); noService = bad === 'none'; mine = own(); return; } // the same tap goes on, recorded
            if (bad !== 'quiet') finish();
        };
        rec.onend = finish;
        // The first time the phone asks "Allow the microphone?". Those seconds were counted as "said nothing", and it was cut while
        // the question was still on the screen (iOS 27.3, 30 Dec 2026): so the time to speak starts when it really listens.
        rec.onstart = rec.onaudiostart = () => { if (over || last.length) return; onReady(); after(FIRST_MS, stop); };
        rec.start();
        after(ASK_MS, stop);
    } catch { bad = 'none'; setTimeout(finish); }
    return { stop, drop };
}
