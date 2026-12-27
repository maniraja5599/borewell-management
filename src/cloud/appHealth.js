// Problems that give no error (owner, 25 Dec 2026: "the app must find more of its errors"): the app closed by itself, the
// screen was stuck, a popup stands in the wrong place, the page is wider than the phone, a file of the app is missing.
// Each goes to the super admin's "App errors" like any other error (errorLog.js), once for each opening of the app.
// Words only: no customer, no amount, nothing typed. It looks every 10 seconds while the app is on the screen.
import { noteError, pageNow } from './errorLog.js';

const KEY = 'drillrig_open_beat';
const BEAT = 10e3;
const SOON = 90e3; // opened again this soon after the last beat = it did not close because the person had finished

/** Was the app cut off while it was on the screen? The mark is taken away each time it is left the normal way (pure).
 *  left = when it was last left the normal way (leftNote below): at or after the mark = closed by the person. */
export const cutOff = (mark, now, left = 0) => !!mark && Number.isFinite(mark.t) && now - mark.t >= 0 && now - mark.t <= SOON && !(left >= mark.t);
/** One line for "stuck", in two steps so that the same thing stays one line in the list (pure). */
export const stuckText = (ms) => (ms >= 8000 ? 'Screen was stuck for 8 seconds or more' : ms >= 3000 ? 'Screen was stuck for 3 to 8 seconds' : '');
/** Was the person waiting? A phone that puts the app to sleep in the middle of a task counts the sleep as "stuck" (27 Dec 2026):
 *  only a task that began after the app came on the screen counts. All in milliseconds since the page opened (pure). */
export const waited = (start, shownAt) => start >= shownAt;
/** What is wrong with the look of the page now, or '' (pure). popup = { top, bottom, layerTop, layerBottom, low } or null. */
export function lookProblem({ height, width, pageWidth, popup = null }) {
    if (popup && (popup.layerTop > 2 || popup.layerBottom < height - 2)) return 'Popup: the page shows bright beside it';
    if (popup?.low && (popup.bottom < height - 2 || popup.top < -2)) return 'Popup is not at the bottom of the screen';
    return pageWidth > width + 2 ? 'Page is wider than the screen' : '';
}
/** "main-p9ux88Y2.js" = "main.js": the same file over new versions (pure). */
export const fileName = (url) => String(url || '').split(/[?#]/)[0].split('/').pop().replace(/-[A-Za-z0-9_-]{8}(\.\w+)$/, '$1').slice(0, 60);

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
// Left and swiped away at once: Chrome forgets that the mark was taken away (it writes localStorage to the phone a little
// later), so a normal closing looked like a crash (seen 25 Dec 2026, tried on Chrome: IndexedDB keeps it). One time is kept there.
let db = null; let note = null; // note = the open store: writing must start at once, the page may be gone a moment later
const openNote = () => { db ??= new Promise((ok) => { try { const o = indexedDB.open('drillrig-left', 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onsuccess = () => { note = o.result; ok(note); }; o.onerror = o.onblocked = () => ok(null); } catch { ok(null); } }); return db; };
const writeLeft = () => { try { const t = note?.transaction('s', 'readwrite'); t?.objectStore('s').put(Date.now(), 'left'); t?.commit?.(); } catch { /* only a note */ } };
const readLeft = async () => { try { const d = await openNote(); return await new Promise((ok) => { if (!d) { ok(0); return; } const g = d.transaction('s').objectStore('s').get('left'); g.onsuccess = () => ok(Number(g.result) || 0); g.onerror = () => ok(0); }); } catch { return 0; } };
const said = new Set();
const say = (text, at) => { if (text && !said.has(text)) { said.add(text); noteError(text, '', at); } };

function measure() {
    const root = document.documentElement;
    if (root.classList.contains('kb-fit') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return ''; // typing: things move
    const layer = [...document.querySelectorAll('.tm-overlay, .rig-sheet-overlay')].filter((e) => e.getClientRects().length).pop();
    const sheet = layer?.querySelector('.tt-sheet, .tm-sheet, .rig-sheet');
    let popup = null;
    if (sheet) {
        const l = layer.getBoundingClientRect(); const s = sheet.getBoundingClientRect();
        popup = { top: s.top, bottom: s.bottom, layerTop: l.top, layerBottom: l.bottom, low: root.clientWidth < 560 && getComputedStyle(layer).alignItems === 'flex-end' };
    }
    return lookProblem({ height: window.innerHeight, width: root.clientWidth, pageWidth: root.scrollWidth, popup });
}

export function initAppHealth() {
    if (initAppHealth.done || typeof window === 'undefined') return;
    initAppHealth.done = true;
    const before = read();
    const seen = () => document.visibilityState === 'visible';
    const beat = () => { if (seen() && document.hasFocus()) try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), page: pageNow() })); } catch { /* full */ } };
    const leave = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } writeLeft(); };
    const look = () => { const bad = seen() ? measure() : ''; if (bad) setTimeout(() => { if (seen() && measure() === bad) say(bad); }, 1500); }; // twice: not in the middle of a slide
    // Another window of the app may be the one that left the mark: then the mark goes on moving.
    const wasLeft = readLeft(); // asked now: before this opening writes its own
    if (cutOff(before, Date.now())) setTimeout(async () => { const left = await wasLeft; if (cutOff(before, before.t, left) && read()?.t === before.t) say('App closed by itself', { page: before.page }); beat(); }, BEAT + 3000);
    else setTimeout(beat, 1000);
    let on = false;
    let shownAt = seen() ? 0 : Infinity; // when the app came on the screen, for "stuck"
    setInterval(() => { if (on) beat(); look(); }, BEAT);
    setTimeout(() => { on = true; }, BEAT + 3500);
    document.addEventListener('visibilitychange', () => { shownAt = seen() ? performance.now() : Infinity; if (seen()) { if (on) beat(); setTimeout(look, 1200); } else leave(); });
    window.addEventListener('pagehide', leave);
    // The list of open apps (Recents): Android says "hidden" only 1.1 seconds later, and a card swiped away before that looked like
    // a crash (measured on a phone, 27 Dec 2026). The focus goes at once; it comes back when the person comes back.
    window.addEventListener('blur', () => { if (!document.hasFocus()) leave(); });
    window.addEventListener('focus', () => { if (on) beat(); });
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (stuckText(e.duration)) setTimeout(() => { if (seen() && waited(e.startTime, shownAt)) say(stuckText(e.duration)); }, 500); }).observe({ type: 'longtask', buffered: true }); } catch { /* iPhone does not tell */ }
    // A picture or file of the app that is not on the server (no signal is not a fault: then this question fails too).
    window.addEventListener('error', (e) => {
        const url = e.target?.src || e.target?.href;
        if (!url || !String(url).startsWith(`${location.origin}/`)) return;
        fetch(url, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.status === 404) say(`File is missing: ${fileName(url)}`); }).catch(() => {});
    }, true);
}
