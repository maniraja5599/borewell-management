// The last 5 things a person did before an error (owner, 31 Dec 2026: "App errors must learn by itself"). Page and button
// names of the app only: never a text on the screen, a customer, an amount or anything typed. Kept in memory; they leave the
// phone only together with an error (errorLog.js). Also here: a button that does nothing, however often it is tapped.
const KEEP = 5;
const TAPPABLE = 'button, a[href], summary, select, [role="button"], [role="tab"], [role="switch"], [role="radio"], .b-nav-item';
let ring = [];

/** A name the app itself gave to the button; numbers in it can belong to a record, so they go (pure). */
export const nameOf = ({ id = '', tab = '', cls = '' }) => String(id || tab || cls.split(/\s+/).filter((c) => c && !/^(btn|is-|on$|active|tt-btn$)/.test(c))[0] || '')
    .replace(/[^\w-]+/g, '').replace(/\d{3,}|[0-9a-f]{8}-[0-9a-f-]+/gi, '').slice(0, 40);
/** One more step; the same button again on the same page is one step (pure). */
export function addStep(list, x) {
    const last = list[list.length - 1];
    return (last && last.p === x.p && last.b === x.b ? [...list.slice(0, -1), { ...x, n: Math.min(99, (last.n || 1) + 1) }] : [...list, x]).slice(-KEEP);
}
/** As they are sent: page, button, how many seconds before the error, taps (pure). */
export const stepsAt = (list, now) => (Array.isArray(list) ? list : []).slice(-KEEP).map((x) => ({ p: String(x.p || ''), b: String(x.b || ''), s: Math.max(0, Math.min(86400, Math.round((now - x.t) / 1000))) || 0, ...(x.n > 1 ? { n: x.n } : {}) }));

export const rawSteps = () => ring;
export const lastSteps = (now = Date.now()) => stepsAt(ring, now);

/** The app's own name of the button that was tapped, or ''. */
export const tapName = (node) => { const el = node?.closest?.(TAPPABLE); return el ? read(el) : ''; };
/** The last button before a moment, when it was tapped in the minute before: { p, b, s } or null (pure). */
export function lastTap(list, now) { const x = [...(list || [])].reverse().find((q) => q.b); const s = x ? Math.round((now - x.t) / 1000) : -1; return s >= 0 && s <= 60 ? { p: x.p, b: x.b, s } : null; }
const read = (el) => nameOf({ id: el.id, tab: el.dataset?.tab || el.dataset?.act || el.dataset?.k || '', cls: typeof el.className === 'string' ? el.className : '' });

/** Tapped 3 times inside 3 seconds (pure). taps = times in ms, the newest last. */
export const threeTaps = (taps) => taps.length >= 3 && taps[taps.length - 1] - taps[taps.length - 3] <= 3000;

// The page as it stands now, as one short text: what is written, what is open and chosen, typed values, scroll, focus. Taken some
// moments after a tap, so the tap never waits for it. Counting changes alone was no use: New Bill draws its small rows again on
// every tap, and the line on top turns by itself.
function picture(el) {
    const b = document.body.cloneNode(true);
    b.querySelectorAll('.header-dynamic-marquee, script, style, canvas').forEach((x) => x.remove());
    if (el.id) b.querySelector(`#${CSS.escape(el.id)}`)?.removeAttribute('class');
    const html = b.innerHTML; let sum = 0;
    for (let i = 0; i < html.length; i += 1) sum = (sum * 31 + html.charCodeAt(i)) | 0;
    return `${html.length}:${sum}|${[...document.querySelectorAll('input, select, textarea')].map((i) => `${i.value.length}${i.checked ? '+' : ''}${i.value.slice(-3)}`).join()}|${window.scrollY}|${document.activeElement?.id || document.activeElement?.tagName}`;
}
const message = () => !!document.getElementById('toastContainer')?.childElementCount;
// Already chosen, off, or made to be tapped often (numbers, the bird): silence is right there.
const quiet = (el) => el.disabled || el.matches('[aria-selected="true"], [aria-pressed="true"], [aria-checked="true"], [aria-current], [aria-disabled="true"], .active, .on, .is-on, a, select')
    || !!el.closest('.num-pad, .np-pad, .kp, [data-quiet]') || !!el.querySelector('canvas');

/** Follow the taps. page() = the open page; dead(name) = this button did nothing three times. */
export function watchSteps(page, dead) {
    let same = null; let taps = [];
    document.addEventListener('click', (e) => {
        try {
            const el = e.target?.closest?.(TAPPABLE);
            if (!el) return;
            const now = Date.now(); const name = read(el);
            ring = addStep(ring, { t: now, p: page(), b: name });
            taps = same === el && now - taps.at(-1) <= 1500 ? [...taps, now].slice(-3) : [now]; same = el; // a slow first tap begins anew
            if (taps.length !== 2 || !name || quiet(el)) return;
            let first = ''; let alive = false; // the second quick tap: from now on look whether anything on the page is another
            const look = () => { try { const p = message() ? '' : picture(el); if (!p || (first && p !== first)) alive = true; first ||= p; } catch { alive = true; } };
            setTimeout(look, 160); setTimeout(() => { if (!alive) look(); }, 1000); // small pictures are painted a moment after the words
            setTimeout(() => {
                if (alive || same !== el || !threeTaps(taps) || !el.isConnected || document.visibilityState !== 'visible' || !document.hasFocus()) return;
                look(); if (!alive) dead(name);
            }, 3200);
        } catch { /* a tap must always go on */ }
    }, true);
}
