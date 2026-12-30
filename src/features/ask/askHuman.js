// Chittu's voice (owner, 30 Dec 2026: names too): the answer goes to our server (supabase/functions/drillrig-say), Google says it, the
// sound comes back, becomes the voice of a small bird (birdVoice.js) and is played here. No signal, not signed in, today's part used up: askSpeak.js takes the phone's own voice.
//   • A phone number never goes there: such an answer is said by the phone's own voice.
//   • The same sentence is asked only once while the app is open.
import { getSupabase } from '../../cloud/auth.js';
import { birdSound, wav } from './birdVoice.js';

const WAIT_MS = 9000;
const KEEP = 8; // sentences
const REST = { full: 60, sign: 10, none: 5 }; // minutes it does not ask again
const kept = new Map(); // words → the address of the sound
let rests = 0;

/** A mobile number, also with +91, spaces or a dash in it (pure). */
export const hasNumber = (text) => /(?<!\d)(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/.test(String(text || ''));
export const canHuman = (text, lang = '', words = text) => Boolean(text) && navigator.onLine !== false && typeof window.Audio === 'function' && !hasNumber(text) && (Date.now() > rests || kept.has(`${lang}|${words}`));

let player = null; let open = false;
/** Called in a tap: an iPhone lets a player speak later only when a tap has started it once. The same player is used from then on. */
export function openPlayer() {
    if (open || typeof window.Audio !== 'function') return;
    try { player ||= new window.Audio(); player.src = URL.createObjectURL(wav(new Float32Array(400), 8000)); Promise.resolve(player.play()).then(() => { open = true; }).catch(() => {}); } catch { /* the phone's own voice */ }
}

async function sound(text, lang) {
    const key = `${lang}|${text}`; const had = kept.get(key);
    if (had) return had;
    const sb = await getSupabase(); const { data: s } = await sb.auth.getSession();
    let why = 'sign'; let data = null;
    if (s?.session) {
        const late = new Promise((r) => setTimeout(() => r({ error: true }), WAIT_MS));
        const got = await Promise.race([sb.functions.invoke('drillrig-say', { body: { text, lang } }), late]);
        if (got.error) return '';
        data = got.data; why = data?.why || 'none';
    }
    if (!(data instanceof Blob) || data.size < 200) { rests = Date.now() + (REST[why] || 0) * 60000; return ''; }
    const url = URL.createObjectURL(await birdSound(data) || new Blob([data], { type: 'audio/mpeg' }));
    kept.set(key, url);
    if (kept.size > KEEP) { const [old, at] = kept.entries().next().value; kept.delete(old); URL.revokeObjectURL(at); }
    return url;
}

/** Say it. onStart() = the sound begins, onEnd() = it is over, onFail() = no human voice now. → stop() */
export function sayHuman(text, lang, { onStart, onEnd, onFail }) {
    let over = false; let timer = 0;
    const once = (f) => () => { if (over) return; over = true; clearTimeout(timer); if (player) { player.onended = null; player.onerror = null; } f(); };
    const fail = once(onFail); const end = once(onEnd);
    (async () => {
        const url = await sound(text, lang); if (over) return;
        if (!url) { fail(); return; }
        player ||= new window.Audio();
        player.onended = end; player.onerror = fail; player.src = url;
        await player.play(); if (over) return;
        open = true; onStart();
        timer = setTimeout(end, 8000 + text.length * 260); // a call came in, the phone stopped it: never hangs
    })().catch(fail);
    return once(() => { try { player?.pause(); } catch { /* it had stopped */ } });
}
