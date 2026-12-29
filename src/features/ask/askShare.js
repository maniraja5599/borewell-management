// Ask DrillRig: what one business taught Chittu helps the others (owner, 29 Dec 2026; server: drillrig_ask_teach / drillrig_ask_words, 0088).
// Goes out: one new word as it sounds and which question it means ("nilubai" → due). Never the sentence, a name, a village or a number.
// Comes back: words that at least three businesses taught the same way and nobody another way. A phone uses them only when it does
// not know a sentence itself, and only to find the question: the numbers are always this phone's own.
import { getCurrentAccount, getSupabase } from '../../cloud/auth.js';
import { storage } from '../../data/storage.js';
import { smallWords, sound, tokens } from './askMath.js';

const KEY = 'drillrig_ask_words';
const DAY = 864e5;
const GOOD = /^[a-z]{4,24}$/;

/** The one word that was not known, as it sounds; '' when there were none or several (pure). */
export function oneWord(rest) {
    const t = tokens(rest).filter((x) => !smallWords.has(x.s));
    return t.length === 1 && GOOD.test(t[0].s) ? t[0].s : '';
}
/** Is it part of a name this phone knows: a person, a village, a rig, a kind of expense (pure). */
export function isName(word, know = {}) {
    return [...(know.people || []), ...(know.places || []), ...(know.rigs || []), ...(know.kinds || [])]
        .some((x) => [x.name, x.place].filter(Boolean).join(' ').split(/[^\p{L}\p{M}]+/u).map(sound).some((s) => s.length > 2 && (s === word || (s.length > 3 && word.startsWith(s)) || (word.length > 3 && s.startsWith(word)))));
}
const read = () => { try { const d = JSON.parse(storage.getRaw(KEY) || 'null'); return d && Array.isArray(d.list) ? d : { at: 0, list: [] }; } catch { return { at: 0, list: [] }; } };
/** Words that hold for everybody: [{ key: '', word, id }]. */
export const sharedWords = () => read().list.filter((x) => x && GOOD.test(x.w) && /^[a-z]+$/.test(x.id || '')).map((x) => ({ key: '', word: x.w, id: x.id }));

const call = async (name, args) => { if (navigator.onLine === false || !await getCurrentAccount()) return null; const { data, error } = await (await getSupabase()).rpc(name, args); return error ? null : data; };
/** One word of this business goes to the server. No signal or an old server: it stays on this phone, nothing is said. */
export function shareWord(word, id, know) {
    if (!word || isName(word, know)) return false;
    call('drillrig_ask_teach', { p_word: word, p_means: id }).catch(() => {});
    return true;
}
/** Once a day, in the background. */
export function freshWords(now = Date.now()) {
    if (now - read().at < DAY) return;
    call('drillrig_ask_words').then((list) => { if (Array.isArray(list)) storage.setRaw(KEY, JSON.stringify({ at: now, list: list.slice(0, 500) })); }).catch(() => {});
}
