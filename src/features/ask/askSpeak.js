// Chittu says its answer aloud (owner, 30 Dec 2026). Asked by voice: it speaks by itself. Typed: it is quiet, and a tap on the speaker of an
// answer says it. First the human voice of Google (askHuman.js); without signal, or when that gives nothing, the phone's own voice.
// Neither there: it stays quiet, and says so on a tap.
import { storage } from '../../data/storage.js';
import { TONGUES } from './askVoice.js';
import { canHuman, openPlayer, sayHuman } from './askHuman.js';
import { asTamilSays } from './tamilNumbers.js';

const KEY = 'drillrig_ask_aloud'; // 'off' = never by itself
const MOST = 400; // letters
export const aloud = () => { try { return storage.getRaw(KEY) !== 'off'; } catch { return true; } };
export const setAloud = (on) => { try { storage.setRaw(KEY, on ? 'on' : 'off'); } catch { /* full phone */ } };

const synth = () => (typeof window !== 'undefined' && typeof window.SpeechSynthesisUtterance === 'function' && window.speechSynthesis) || null;
export const canSpeak = () => Boolean(synth()) || (typeof window !== 'undefined' && typeof window.Audio === 'function');

const RUPEES = { en: 'rupees', ta: 'ரூபாய்', hi: 'रुपये', kn: 'ರೂಪಾಯಿ', te: 'రూపాయలు', ml: 'രൂപ' };
const FEET = { en: 'feet', ta: 'அடி', hi: 'फुट', kn: 'ಅಡಿ', te: 'అడుగులు', ml: 'അടി' };
const LITRES = { en: 'litres', ta: 'லிட்டர்', hi: 'लीटर', kn: 'ಲೀಟರ್', te: 'లీటర్లు', ml: 'ലിറ്റർ' };

/** Tanglish is said by the Tamil voice, from the Tamil sentence. */
export const voiceLang = (lang) => (lang === 'tl' ? 'ta' : RUPEES[lang] ? lang : 'en');

/** The words as they are said (pure): "₹6,03,600" → "603600 rupees", "820 ft" → "820 feet". Signs and pictures are left out. */
export function spoken(text, lang = 'en') {
    const l = voiceLang(lang);
    return String(text || '')
        .replace(/(\d),(?=\d)/g, '$1')
        .replace(/[-−]\s?₹\s?(\d)/g, 'minus ₹$1')
        .replace(/₹\s?(\d+(?:\.\d+)?)/g, `$1 ${RUPEES[l]}`)
        .replace(/(\d)\s?ft\b/g, `$1 ${FEET[l]}`)
        .replace(/(\d)\s?L\b/g, `$1 ${LITRES[l]}`)
        .replace(/\p{Extended_Pictographic}|[#*_“”"•·✓✕›]/gu, ' ')
        .replace(/\s+/g, ' ').trim();
}

/** The best voice of the phone for a language (pure): a natural one first, one that is on the phone before one from the internet. */
export function bestVoice(voices, lang) {
    const mine = [...(voices || [])].filter((v) => v && String(v.lang || '').replace('_', '-').toLowerCase().split('-')[0] === lang);
    const points = (v) => (/natural|neural|premium|enhanced|siri/i.test(`${v.name} ${v.voiceURI || ''}`) ? 4 : 0) + (/[-_]IN\b/i.test(v.lang) ? 3 : 0) + (v.localService ? 1 : 0) + (v.default ? 0.5 : 0) - (/compact|espeak/i.test(`${v.name} ${v.voiceURI || ''}`) ? 2 : 0);
    return mine.sort((a, b) => points(b) - points(a))[0] || null;
}

let now = null; // { stop, done } of what is being said

/** Stop at once. */
export function hushVoice() { const was = now; now = null; try { was?.stop(); } catch { /* it had stopped */ } was?.done(); }

/** An iPhone speaks only after a tap has let it once: called when Chittu is opened. */
let woken = false;
export function wakeVoice() {
    const s = synth(); if (!s || woken) return;
    woken = true;
    try { s.getVoices(); const u = new window.SpeechSynthesisUtterance(' '); u.volume = 0; s.speak(u); } catch { /* no voice */ }
}

/** Say it. onStart() = the voice begins. onEnd(why) = finished or stopped ('' ), or 'none' = no voice for the language here. tap = called in a tap. */
export function say(text, lang, { onStart = () => {}, onEnd = () => {}, tap = false } = {}) {
    hushVoice();
    const l = voiceLang(lang); const words = spoken(text, l).slice(0, MOST);
    if (tap) openPlayer();
    const own = () => { const why = sayOwn(words, l, onEnd); if (why) onEnd(why); else onStart(); };
    if (!words) { onEnd('none'); return; }
    const talk = (l === 'ta' ? asTamilSays(words) : words).slice(0, MOST);
    if (!canHuman(words, l, talk)) { own(); return; }
    const me = { stop: () => {}, done: () => onEnd('') }; now = me;
    const mine = (f) => () => { if (now === me) f(); };
    me.stop = sayHuman(talk, l, { onStart: mine(onStart), onEnd: mine(() => { now = null; onEnd(''); }), onFail: mine(() => { now = null; own(); }) });
}

/** The phone's own voice. → '' it speaks, 'none' = it has none for the language. */
function sayOwn(words, l, onEnd) {
    const s = synth(); if (!s) return 'none';
    const voices = s.getVoices(); const voice = bestVoice(voices, l);
    if (!voice && voices.length) return 'none'; // the wrong voice would read it as nonsense
    const u = new window.SpeechSynthesisUtterance(words);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || TONGUES.find(([k]) => k === l)?.[2] || 'en-IN'; u.rate = 0.98; u.pitch = 1.08;
    let timer = 0;
    const me = { u, stop: () => s.cancel(), done: () => { clearTimeout(timer); onEnd(''); } }; // u is kept: some browsers forget a voice nobody holds
    const end = () => { if (now === me) { now = null; me.done(); } };
    u.onend = end; u.onerror = end;
    timer = setTimeout(end, 6000 + words.length * 160); // some phones never say that they finished
    now = me;
    try { s.resume(); s.speak(u); } catch { now = null; clearTimeout(timer); return 'none'; }
    return '';
}
