// Problems that give no error (owner, 25 Dec 2026: "the app must find more of its errors"): the app closed by itself, the
// screen was stuck, a popup stands in the wrong place, the page is wider than the phone, a file of the app is missing.
// Each goes to the super admin's "App errors" like any other error (errorLog.js), once for each opening of the app.
// Words only: no customer, no amount, nothing typed. It looks every 10 seconds while the app is on the screen.
import { noteError, pageNow, knowRoom } from './errorLog.js';
import { rawSteps, stepsAt, tapName } from './steps.js';

const KEY = 'drillrig_open_beat';
const BEAT = 10e3;
const SOON = 90e3; // opened again this soon after the last beat = it did not close because the person had finished

/** Was the app cut off while it was on the screen? The mark is taken away each time it is left the normal way (pure).
 *  left = when it was last left the normal way (leftNote below): at or after the mark = closed by the person. */
export const cutOff = (mark, now, left = 0) => !!mark && Number.isFinite(mark.t) && now - mark.t >= 0 && now - mark.t <= SOON && !(left >= mark.t);
/** One line for "stuck", in two steps so that the same thing stays one line in the list (pure). */
export const stuckText = (ms) => (ms >= 8000 ? 'Screen was stuck for 8 seconds or more' : ms >= 3000 ? 'Screen was stuck for 3 to 8 seconds' : '');
/** From the tap on the app to the first page, in two steps (pure). */
export const slowOpenText = (ms) => (ms >= 10000 ? 'Opening took 10 seconds or more' : ms >= 5000 ? 'Opening took 5 to 10 seconds' : '');
/** Where the time went: internet = until all files of the app were here, phone = starting it. Mostly internet = a line of its own,
 *  only a hint: 5 of the first 6 reports (31 Dec 2026) could not say which of the two it was (pure). */
export function slowOpen(ms, files, first) {
    const text = slowOpenText(ms); const net = Math.max(0, Math.min(ms, files));
    return text && { text: `${text}${net >= ms * .7 ? ', slow internet' : ''}`, place: `open:internet ${(net / 1000).toFixed(1)} s, phone ${((ms - net) / 1000).toFixed(1)} s, ${first ? 'first time' : 'opened before'}` };
}
/** A tap that was answered late, in one step (3 seconds and more is "stuck") (pure). */
export const slowTapText = (ms, name) => (ms >= 1000 && ms < 3000 ? `A tap was answered after 1 to 3 seconds${name ? `: ${name}` : ''}` : '');
/** So little room that the next pictures or bills may not be saved (pure). */
export const roomIsLow = (bytes) => Number.isFinite(bytes) && bytes < 25 * 1048576;
/** Was the person waiting? A phone that puts the app to sleep in the middle of a task counts the sleep as "stuck" (27 Dec 2026):
 *  only a task that began after the app came on the screen counts. All in milliseconds since the page opened (pure). */
export const waited = (start, shownAt) => start >= shownAt;
/** What is wrong with the look of the page now, or '' (pure). popup = { top, bottom, layerTop, layerBottom, low, gap } or null;
 *  gap = the room it leaves below itself on purpose (Ask DrillRig is a card with 10 px around it: a false report on 31 Dec 2026).
 *  seen = how much of the page is seen, when its own bar or the keyboard has pushed it up. Safari then measures from the part
 *  that is seen: a popup right at the bottom of it says 813 of 868. Two such reports (30 Dec 2026) were no fault: tried with
 *  real taps on an iPhone simulator, 31 Dec 2026. */
export function lookProblem({ height, width, pageWidth, popup = null, seen: part = height }) {
    // No screen to measure: the phone is folding, turning, or showing the app as a small window. "Popup: top 0 bottom 0 of 0" (31 Dec 2026).
    if (!(height >= 240 && width >= 240) || (popup && !(popup.layerBottom > popup.layerTop))) return '';
    if (popup && part < height - 2 && Math.abs(popup.layerBottom - part) <= 3 && (!popup.low || Math.abs(popup.bottom + (popup.gap || 0) - part) <= 3)) popup = null;
    const shade = height * .4 - 2; // the dark layer goes on this far beside itself (sheets-phone.css)
    if (popup && (popup.layerTop > shade || popup.layerBottom < height - shade)) return 'Popup: the page shows bright beside it';
    if (popup?.low && (popup.bottom + (popup.gap || 0) < height - 2 || popup.top < -2)) return 'Popup is not at the bottom of the screen';
    return pageWidth > width + 2 ? 'Page is wider than the screen' : '';
}
/** "main-p9ux88Y2.js" = "main.js": the same file over new versions (pure). */
export const fileName = (url) => String(url || '').split(/[?#]/)[0].split('/').pop().replace(/-[A-Za-z0-9_-]{8}(\.\w+)$/, '$1').slice(0, 60);

/** Which part of the app kept the screen busy, and after what: "main.js:1:52011 after BUTTON#pdfBtn.onclick" (pure).
 *  Two "stuck" reports could not be mended because they said only that it was stuck (30 Dec 2026). Never a text of the page. */
export function busyPlace(scripts) {
    const x = [...(scripts || [])].sort((a, b) => b.duration - a.duration)[0];
    if (!x) return '';
    const by = String(x.invoker || '').replace(/https?:\/\/\S+/g, (u) => fileName(u)).replace(/[^\w#.: -]+/g, '').replace(/\d{3,}|[0-9a-f]{8}-[0-9a-f-]+/gi, '#').slice(0, 50);
    const file = fileName(x.sourceURL);
    return `${file || 'app'}:1:${Math.max(0, Number(x.sourceCharPosition) || 0)}${by && by !== file ? ` after ${by}` : ''}`.slice(0, 120);
}
/** What is known of a long wait: the part of the app; "drawing" = the phone was painting, no part of the app was at work;
 *  "not told" = the phone gives no reason. And how long after the opening (pure; a report of 31 Dec 2026 said nothing). */
export function stuckPlace(start, frame) {
    const s = start / 1000;
    const when = s < 10 ? 'just opened' : s < 60 ? 'first minute' : 'in use';
    return frame?.place ? `${frame.place}, ${when}`.slice(0, 120) : `${frame ? 'drawing' : 'not told'}: ${when}`; // before the ":" = one line in the list
}

const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
// Left and swiped away at once: Chrome forgets that the mark was taken away (it writes localStorage to the phone a little
// later), so a normal closing looked like a crash (seen 25 Dec 2026, tried on Chrome: IndexedDB keeps it). One time is kept there.
let db = null; let note = null; // note = the open store: writing must start at once, the page may be gone a moment later
const openNote = () => { db ??= new Promise((ok) => { try { const o = indexedDB.open('drillrig-left', 1); o.onupgradeneeded = () => o.result.createObjectStore('s'); o.onsuccess = () => { note = o.result; ok(note); }; o.onerror = o.onblocked = () => ok(null); } catch { ok(null); } }); return db; };
const writeLeft = () => { try { const t = note?.transaction('s', 'readwrite'); t?.objectStore('s').put(Date.now(), 'left'); t?.commit?.(); } catch { /* only a note */ } };
const readLeft = async () => { try { const d = await openNote(); return await new Promise((ok) => { if (!d) { ok(0); return; } const g = d.transaction('s').objectStore('s').get('left'); g.onsuccess = () => ok(Number(g.result) || 0); g.onerror = () => ok(0); }); } catch { return 0; } };
const said = new Set();
const say = (text, at) => { if (text && !said.has(text)) { said.add(text); noteError(text, '', at); } };
let standing = ''; // the numbers of the popup looked at last: "popup:top 0 bottom 712 of 764, moved 0"

function measure() {
    const root = document.documentElement;
    if (window.innerHeight < 240 || root.clientWidth < 240) return '';
    const panel = document.querySelector('.tab-panel.active');
    if (panel && !document.getElementById('signInGate') && document.getElementById('appSplashScreen') === null && panel.getBoundingClientRect().height < 24 && getComputedStyle(panel).display !== 'none') return 'Page is empty';
    if (root.classList.contains('kb-fit') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return ''; // typing: things move
    const layer = [...document.querySelectorAll('.tm-overlay, .rig-sheet-overlay')].filter((e) => e.getClientRects().length).pop();
    const sheet = layer?.querySelector('.tt-sheet, .tm-sheet, .rig-sheet');
    let popup = null;
    if (sheet) {
        const l = layer.getBoundingClientRect(); const s = sheet.getBoundingClientRect(); const look = getComputedStyle(layer); const gap = Math.round(parseFloat(look.paddingBottom)) || 0;
        standing = `popup:top ${Math.round(l.top)} bottom ${Math.round(l.bottom)} of ${window.innerHeight}, sheet ${Math.round(s.top)} to ${Math.round(s.bottom)} gap ${gap}, moved ${Math.round(window.visualViewport?.offsetTop || 0)}, seen ${Math.round(window.visualViewport?.height || 0)}`;
        popup = { top: s.top, bottom: s.bottom, layerTop: l.top, layerBottom: l.bottom, low: root.clientWidth < 560 && look.alignItems === 'flex-end', gap };
    }
    return lookProblem({ height: window.innerHeight, width: root.clientWidth, pageWidth: root.scrollWidth, popup, seen: window.visualViewport?.height });
}

/** The first page stands: how long did it take? Only when the person was looking all the time. */
export function openedIn(ms = performance.now(), shown = !hiddenOnce) { const x = shown && slowOpen(ms, codeAt, !navigator.serviceWorker?.controller); if (x) say(x.text, { place: x.place }); }
const codeAt = typeof performance === 'undefined' ? 0 : performance.now(); // this line runs when every file of the app is here
let hiddenOnce = typeof document !== 'undefined' && document.visibilityState !== 'visible';

export function initAppHealth() {
    if (initAppHealth.done || typeof window === 'undefined') return;
    initAppHealth.done = true;
    const before = read();
    const seen = () => document.visibilityState === 'visible';
    const beat = () => { if (seen() && document.hasFocus()) try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), page: pageNow(), steps: rawSteps() })); } catch { /* full */ } };
    const leave = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } writeLeft(); };
    const look = () => { const bad = seen() ? measure() : ''; if (bad) setTimeout(() => { if (seen() && measure() === bad) say(bad, { place: /^Popup/.test(bad) ? standing : '' }); }, 1500); }; // twice: not in the middle of a slide
    // Another window of the app may be the one that left the mark: then the mark goes on moving.
    const wasLeft = readLeft(); // asked now: before this opening writes its own
    if (cutOff(before, Date.now())) setTimeout(async () => { const left = await wasLeft; if (cutOff(before, before.t, left) && read()?.t === before.t) say('App closed by itself', { page: before.page, steps: stepsAt(before.steps, before.t), t: before.t, raw: before.steps }); beat(); }, BEAT + 3000);
    else setTimeout(beat, 1000);
    setTimeout(async () => { // the room left on the phone: with every error, and as a line of its own when it is nearly gone
        try { const e = await navigator.storage?.estimate?.(); if (!e?.quota) return; const free = e.quota - (e.usage || 0); knowRoom(free < 1024 * 1048576 ? free : undefined); if (roomIsLow(free)) say('Phone space is nearly full'); } catch { /* not told */ }
    }, 4000);
    let on = false;
    let shownAt = seen() ? 0 : Infinity; // when the app came on the screen, for "stuck"
    setInterval(() => { if (on) beat(); look(); }, BEAT);
    setTimeout(() => { on = true; }, BEAT + 3500);
    document.addEventListener('visibilitychange', () => { shownAt = seen() ? performance.now() : Infinity; if (!seen()) hiddenOnce = true; if (seen()) { if (on) beat(); setTimeout(look, 1200); } else leave(); });
    window.addEventListener('pagehide', leave);
    // The list of open apps (Recents): Android says "hidden" only 1.1 seconds later, and a card swiped away before that looked like
    // a crash (measured on a phone, 27 Dec 2026). The focus goes at once; it comes back when the person comes back.
    window.addEventListener('blur', () => { if (!document.hasFocus()) leave(); });
    window.addEventListener('focus', () => { if (on) beat(); });
    let busy = null; // the long piece of work the phone described last (Chrome 123 and newer)
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (stuckText(e.duration)) busy = { from: e.startTime, to: e.startTime + e.duration, place: busyPlace(e.scripts) }; }).observe({ type: 'long-animation-frame', buffered: true }); } catch { /* older phones: no place */ }
    // 1.5 seconds later: the reason comes only after the phone has drawn the page again.
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (stuckText(e.duration)) { const ok = seen() && waited(e.startTime, shownAt); setTimeout(() => { if (ok && seen() && waited(e.startTime, shownAt)) say(stuckText(e.duration), { place: stuckPlace(e.startTime, busy && busy.from <= e.startTime + 50 && busy.to >= e.startTime ? busy : null) }); }, 1500); } }).observe({ type: 'longtask', buffered: true }); } catch { /* iPhone does not tell */ }
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'click' && seen() && waited(e.startTime, shownAt)) say(slowTapText(e.duration, tapName(e.target))); }).observe({ type: 'event', durationThreshold: 1000 }); } catch { /* older phones do not tell */ }
    // A picture or file of the app that is not on the server (no signal is not a fault: then this question fails too).
    window.addEventListener('error', (e) => {
        const url = e.target?.src || e.target?.href;
        if (!url || !String(url).startsWith(`${location.origin}/`)) return;
        fetch(url, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.status === 404) say(`File is missing: ${fileName(url)}`); }).catch(() => {});
    }, true);
}
