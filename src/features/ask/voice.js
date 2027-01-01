// Speaking to Chittu (owner, 1 Jan 2027, look A after tests on both phones: 9 of 9 and 10 of 10 right). The phone itself turns the speech into
// words (voiceEar.js, a worker); the sound never leaves it and is never kept. hear() listens once: it stops by itself when the person has
// finished, or after 12 seconds.
import { inIosApp } from '../../platform/iosApp.js';
import micUrl from './voiceMic.js?url&no-inline';
import { hasSimd, keysOf } from './voiceStore.js';

const RATE = 16000; const LONGEST = 12 * RATE; const QUIET = 1.4 * RATE; const SPOKE = 0.4 * RATE; const NOBODY = 7 * RATE;
const KEEP_MS = 60e3; // the ear stays open this long after the last question: about 100 MB of the phone's memory
/** Can this phone do it at all? If not, the arrow stays as it always was. */
export function canHear(w = globalThis) {
    return Boolean(w.navigator?.mediaDevices?.getUserMedia && w.AudioWorkletNode && w.DecompressionStream && w.caches && w.Worker && w.WebAssembly && (w.navigator.deviceMemory || 4) >= 2 && !inIosApp(w) && hasSimd());
}

let ear = null; // { w, key, ready }
let sleepT = 0;
const shutEar = () => { clearTimeout(sleepT); ear?.w.terminate(); ear = null; };
const reply = (w) => new Promise((ok, no) => {
    w.onmessage = ({ data }) => (data.error ? no(Object.assign(new Error(data.error), { gone: data.gone })) : ok(data));
    w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || 'the ear did not start')); };
});
function openEar(lang) {
    const keys = keysOf(lang); const key = keys.pack.join();
    clearTimeout(sleepT);
    if (ear?.key === key) return ear.ready;
    shutEar();
    const w = new Worker(new URL('./voiceEar.js', import.meta.url)); const me = { w, key }; ear = me;
    me.ready = reply(w); w.postMessage({ open: keys });
    me.ready.then(() => { if (ear === me) { clearTimeout(sleepT); sleepT = setTimeout(shutEar, KEEP_MS); } }, () => { if (ear === me) shutEar(); });
    return me.ready;
}
/** Right after the download: the first opening takes an iPhone some seconds, so it starts before the first tap. */
export const warm = (lang) => { openEar(lang).catch(() => {}); };
async function understand(x, lang) {
    await openEar(lang); const me = ear; if (!me) throw new Error('closed');
    const r = reply(me.w); me.w.postMessage({ hear: { x, lang } }, [x.buffer]);
    try { return (await r).text; } catch (e) { if (ear === me) shutEar(); throw e; } finally { clearTimeout(sleepT); sleepT = setTimeout(shutEar, KEEP_MS); }
}

async function openMic(plain, on) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: plain ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : true });
    let ctx = null;
    const shut = () => { stream.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); };
    try {
        ctx = new AudioContext(); await ctx.audioWorklet.addModule(micUrl);
        const from = ctx.createMediaStreamSource(stream); const node = new AudioWorkletNode(ctx, 'drillrig-mic');
        node.port.onmessage = (e) => on(e.data); from.connect(node);
        if (ctx.state === 'suspended') await ctx.resume();
        return shut;
    } catch (e) { shut(); throw e; }
}

/**
 * Listen once. onStart() = the microphone is open; onLevel(0…1, seconds) for the waves; onRead() = it has all, now it reads.
 * → { stop(), cancel(), done }; done = { text } ('' = nothing heard) or { off: true } when cancelled. It fails with the browser's error, or { gone }.
 */
export function hear(lang, { onStart, onLevel, onRead } = {}) {
    let shut = null; let over = false; let finish; const end = new Promise((r) => { finish = r; });
    const all = []; let n = 0; let floor = 0.004; let spoke = 0; let quiet = 0; let peak = 0; let plain = true; let turn = 0;
    const close = (ok) => { if (over) return; over = true; shut?.(); shut = null; finish(ok); };
    const on = (mine) => (x) => {
        if (over || mine !== turn) return;
        let e = 0; for (const v of x) { e += v * v; peak = Math.max(peak, Math.abs(v)); } e = Math.sqrt(e / x.length);
        all.push(x); n += x.length; onLevel?.(Math.min(1, e * 9), n / RATE);
        if (n < 4800) floor = Math.max(0.0015, Math.min(floor, e));
        if (e > Math.max(0.006, floor * 3)) { spoke += x.length; quiet = 0; } else quiet += x.length;
        if (plain && n >= 2 * RATE && peak < 0.001) { // some phones give no sound at all this way: once more with the phone's own settings
            plain = false; const t = ++turn; shut?.(); shut = null; all.length = 0; n = 0; quiet = 0;
            openMic(false, on(t)).then((s) => { if (over) s(); else shut = s; }, () => close(true)); return;
        }
        if ((spoke > SPOKE && quiet > QUIET) || (spoke <= SPOKE && n > NOBODY) || n > LONGEST) close(true);
    };
    const done = (async () => {
        const opening = openEar(lang); opening.catch(() => {}); // it opens while the person speaks
        const s = await openMic(true, on(0)); if (over) { s(); return { off: true }; }
        shut = s; onStart?.();
        opening.catch(() => close(true)); // it cannot be opened: say so now, not after the person has finished
        if (!await end) return { off: true };
        const said = spoke > SPOKE / 4; if (said) onRead?.(); // the sign first: the ear may still be opening
        await opening;
        if (!said) return { text: '' };
        const x = new Float32Array(all.reduce((t, c) => t + c.length, 0)); let at = 0; for (const c of all) { x.set(c, at); at += c.length; }
        return { text: await understand(x, lang) };
    })();
    return { stop: () => close(true), cancel: () => close(false), done };
}
