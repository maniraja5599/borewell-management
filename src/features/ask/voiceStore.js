// The voice files on this phone: which language, fetching them once, going on where the signal stopped, and taking them away again.
// They stand in a box of their own ("voice-pack"): the service worker lets /voice/ pass and clears only its own boxes (public/sw.js).
import { storage } from '../../data/storage.js';
import { SITE, inIosApp, voiceBytes } from '../../platform/iosApp.js';
import { EAR, EAR_FAST, PAUSE, PACKS, packOf, partsOf } from './voicePacks.js';

export const BOX = 'voice-pack';
const KEY = 'drillrig_voice'; // the language spoken, for this phone
const STILL_MS = 20e3; // nothing came for so long: asked again
const TRIES = 4;
const PIECE = 1024 * 1024;
const here = () => new URL('./voice/', document.baseURI).href;
// The iPhone app's own address cannot name a kept file, so there the names carry the website's address.
const base = () => (inIosApp() ? `${SITE}voice/` : here());
export const voiceLang = () => { const l = storage.getRaw(KEY) || ''; return packOf(l) ? l : ''; };
export const setVoiceLang = (l) => { try { storage.setRaw(KEY, l); } catch { /* a full phone: asked again next time */ } };

// The two commands of a processor WebAssembly may have: many numbers at once (needed), and its newer, faster form.
const can = (b) => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, ...b])); } catch { return false; } };
export const hasSimd = () => can([10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const ear = () => (can([15, 1, 13, 0, 65, 1, 253, 15, 65, 2, 253, 15, 253, 128, 2, 11]) ? EAR_FAST : EAR);
const filesOf = (lang) => [ear(), PAUSE, packOf(lang)];
/** Where the three files of a language are kept, for the ear (voiceEar.js). */
export const keysOf = (lang) => { const [wasm, pause, pack] = filesOf(lang).map((f) => partsOf(f, base()).map((p) => p.key)); return { box: BOX, wasm, pause, pack }; };
export const sizeOf = (lang) => filesOf(lang).reduce((t, f) => t + f.size, 0);
export const mb = (n) => Math.max(1, Math.round(n / 1e6));

const kept = async () => new Set((await (await caches.open(BOX)).keys()).map((r) => r.url));
/** Everything of this language is on the phone. */
export async function isHere(lang) {
    if (!packOf(lang)) return false;
    try { const k = await kept(); return Object.values(keysOf(lang)).flat().every((x) => x === BOX || k.has(x)); } catch { return false; }
}
/** Bytes still to come. */
export async function toCome(lang) {
    try { const k = await kept(); return filesOf(lang).flatMap((f) => partsOf(f, base())).filter((p) => !k.has(p.key)).reduce((t, p) => t + p.to - p.from + 1, 0); } catch { return sizeOf(lang); }
}
export async function removeVoice() { job?.stop(); await caches.delete(BOX); setVoiceLang(''); }
/** Files of an older version, and of a language nobody speaks here any more. */
async function tidy(lang) {
    const box = await caches.open(BOX); const need = new Set(Object.values(keysOf(lang)).flat());
    for (const r of await box.keys()) if (!need.has(r.url)) await box.delete(r);
}

async function onePart(box, url, p, size, step, stop) {
    const ctl = new AbortController(); let t = 0; const wake = () => { clearTimeout(t); t = setTimeout(() => ctl.abort(), STILL_MS); };
    const off = () => ctl.abort(); stop.addEventListener('abort', off); wake();
    try {
        const res = await fetch(url, { headers: { Range: `bytes=${p.from}-${p.to}` }, cache: 'no-store', signal: ctl.signal });
        if (res.status !== 206 && res.status !== 200) throw new Error(`voice file ${res.status}`);
        const whole = res.status === 200; const from = whole ? p.from : 0; const want = p.to - p.from + 1; // a server that cannot send a part sends the whole file
        const out = new Uint8Array(want); let at = 0; const r = res.body.getReader();
        for (;;) {
            const { done, value } = await r.read(); if (done) break; wake();
            const a = Math.max(0, from - at); const b = Math.min(value.length, from + want - at);
            if (b > a) { out.set(value.subarray(a, b), at + a - from); step(b - a); }
            at += value.length; if (at >= from + want) { r.cancel().catch(() => {}); break; }
        }
        if (at < from + want) throw new Error('voice file came short');
        await box.put(p.key, new Response(out));
    } finally { clearTimeout(t); stop.removeEventListener('abort', off); }
}

/** iPhone app: the program itself is inside the app (Apple's rule); only the language file comes from the website, in pieces of 1 MB, by the app (DrillRigPlugin.swift). */
async function appPart(box, f, p, step, stop) {
    let out;
    if (!PACKS.includes(f)) {
        out = new Uint8Array(await (await fetch(here() + f.name)).arrayBuffer());
        if (out.length !== f.size) throw new Error('voice file came short');
        step(out.length);
    } else {
        out = new Uint8Array(p.to - p.from + 1);
        let ok = true; // one piece failed: the others of this try count no more
        const one = async (at) => {
            const b = await voiceBytes(f.name, p.from + at, Math.min(p.to, p.from + at + PIECE - 1));
            if (stop.aborted) throw new DOMException('Stopped', 'AbortError');
            if (ok) { out.set(b, at); step(b.length); }
        };
        try { await Promise.all(Array.from({ length: Math.ceil(out.length / PIECE) }, (_, i) => one(i * PIECE))); } catch (e) { ok = false; throw e; } // one part of 4 MB at once
    }
    await box.put(p.key, new Response(out));
}

let job = null;
/** The download that runs now, or null: { lang, got, total, failed }. */
export const coming = () => job;
/** Fetch a language. on() is called at each step. Two calls share one download. Ends with '' or why it stopped: 'net' | 'full' | 'stop'. */
export function fetchVoice(lang, on) {
    if (job && job.lang === lang && !job.end) { job.ons.add(on); return job.done; }
    job?.stop();
    const ctl = new AbortController(); const me = { lang, got: 0, total: sizeOf(lang), end: false, ons: new Set([on]), stop: () => ctl.abort() }; job = me;
    const tell = () => me.ons.forEach((f) => f(me));
    me.done = (async () => {
        const room = await navigator.storage?.estimate?.().catch(() => null);
        const left = await toCome(lang); me.got = me.total - left; tell();
        if (room?.quota && room.quota - room.usage < left * 1.3) return 'full';
        const box = await caches.open(BOX); const here = await kept();
        for (const f of filesOf(lang)) for (const p of partsOf(f, base())) {
            if (here.has(p.key)) continue;
            for (let n = 1; ; n++) {
                const was = me.got;
                const step = (k) => { me.got += k; tell(); };
                try { await (inIosApp() ? appPart(box, f, p, step, ctl.signal) : onePart(box, base() + f.name, p, f.size, step, ctl.signal)); break; } catch (e) {
                    me.got = was; tell();
                    if (ctl.signal.aborted) return 'stop';
                    if (e?.name === 'QuotaExceededError') return 'full';
                    if (n >= TRIES || navigator.onLine === false) return 'net';
                    await new Promise((r) => setTimeout(r, 1200 * n));
                }
            }
        }
        setVoiceLang(lang); await tidy(lang).catch(() => {});
        return '';
    })().catch((e) => (e?.name === 'QuotaExceededError' ? 'full' : 'net')).then((why) => { me.end = true; if (job === me) job = null; return why; });
    return me.done;
}
