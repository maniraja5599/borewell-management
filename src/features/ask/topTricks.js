// The small Chittu on the button at the top of the app plays too (owner, 1 Jan 2027: "it must do mischief also when it stands at the top").
// Six small stories, made from the same 3D bird (session-tools/canvas/bird3d/play): it hides behind the button and looks out, shows its
// tongue, stands on its head, runs after its tail, sneezes, dances. Only the ones in the chosen colour are fetched, one at a time, and only
// on a good connection. Not while they type, not below a popup, not with "less motion". A tap opens Ask DrillRig as always.
import { bagOf } from './acts.js';
import { calmWanted, liveUrl, lookNow } from './chittu.js';

const URLS = import.meta.glob('./faces/play/*.webp', { query: '?url', import: 'default', eager: true });
/** [what, how long in ms] */
export const TRICKS = [['peek', 6820], ['rasp', 5060], ['stand', 6160], ['chase', 6930], ['sneeze', 5170], ['groove', 6380]];
const LIVE_MS = 7392; // one round of the usual picture: a trick starts where it stands still, so nothing jumps
const FIRST_MS = 7000; const GAP_MS = [18000, 32000];

const slow = () => /2g|3g/.test(navigator.connection?.effectiveType || '');
const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
/** The button is seen, and nothing lies over it. */
function inSight(b) {
    if (!b || b.offsetParent === null || b.classList.contains('is-out')) return false;
    const r = b.getBoundingClientRect(); const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return Boolean(x && b.contains(x));
}
const blobs = new Map();
const blob = (url) => { if (!blobs.has(url)) blobs.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); }).catch((e) => { blobs.delete(url); throw e; })); return blobs.get(url); };

let started = false;
export function startTricks({ rnd = Math.random } = {}) {
    if (started) return; started = true;
    const next = bagOf(TRICKS, rnd); let due = performance.now() + FIRST_MS; let busy = false; let round = 0; let mine = null; let old = '';
    /** A new address every time: only then a moving picture starts from its first moment. */
    const show = async (img, b) => { const u = URL.createObjectURL(b); img.src = u; await img.decode?.().catch(() => {}); if (old) URL.revokeObjectURL(old); old = u; };
    const play = async (btn, img) => {
        busy = true; const look = lookNow(); const [m, ms] = next();
        const url = URLS[`./faces/play/${look}-${m}.webp`];
        if (!url) { busy = false; due = performance.now() + GAP_MS[0]; return; } // a colour without this story: no fetch of "undefined"
        try {
            const [trick, usual] = await Promise.all([blob(url), blob(liveUrl(look))]);
            for (let i = 0; i < 40 && mine === img && round && (performance.now() - round) % LIVE_MS > 320; i++) await new Promise((r) => setTimeout(r, 200));
            if (!img.isConnected || lookNow() !== look || !inSight(btn) || typing()) return;
            btn.dataset.trick = m; img.classList.add('is-play'); await show(img, trick);
            await new Promise((r) => setTimeout(r, ms));
            if (img.isConnected) { img.classList.remove('is-play'); const now = lookNow(); await show(img, now === look ? usual : await blob(liveUrl(now))); /* the colour can change while it plays */ mine = img; round = performance.now(); }
        } catch { /* no signal: it stands there as always */ } finally { delete btn.dataset.trick; busy = false; due = performance.now() + GAP_MS[0] + rnd() * (GAP_MS[1] - GAP_MS[0]); }
    };
    setInterval(() => {
        if (busy || performance.now() < due || document.hidden || calmWanted() || slow() || typing()) return;
        const btn = document.getElementById('headerDashboardBtn'); const img = btn?.querySelector('.ask-face');
        if (img && inSight(btn)) play(btn, img);
    }, 1000);
}
