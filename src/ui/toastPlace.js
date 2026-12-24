// Where a message (ShellMixin.showToast) shows. Owner, 24 Dec 2026: the bar at the bottom lay on the popup's buttons
// ("Download", the last keys of a keypad) and took the first tap.
//   a popup is open : the message has its own row in the popup, right under the title. Nothing lies under it, and what
//                     the person looks at stays where it is: the popup grows up, or the row takes its room from the top
//                     of the list.
//   keyboard is up  : under the app's header (the bottom is behind the keyboard / number pad).
//   else            : the dark bar above the menu (owner, 7 Dec 2026).
// "Saved" often comes just before its popup closes, so the box is looked at again on every change of the page
// (scrollLock.js) and goes back to the page: a message is never lost with its popup.
import { POPUP_SEL, shown } from './scrollLock.js';

const HEADS = '.tt-head, .cust-popup-head, .cdm2-head, .bpp-head, .rw-head, .dup-bill-head, .lc-head, .ob-sheet-head, .pwa-install-badge-box';
const SLIDE_MS = 200;

let box = null; // the one message box, #toastContainer
let row = null; // the box is in a popup: what stands under it, and how far that was put back
let hold = false; // more messages are waiting: the row stays open between two of them
const since = new WeakMap(); // message → when it came

const layer = (n) => Number(getComputedStyle(n).zIndex) || 0;
/** The popup on top: the highest layer; the last one of the same layer. A card that is fading out does not count. */
export function topPopup() {
    let top = null;
    for (const p of document.querySelectorAll(POPUP_SEL)) {
        if (!shown(p) || (p.classList.contains('sw-overlay') && !p.classList.contains('show'))) continue;
        if (!top || layer(p) >= layer(top)) top = p;
    }
    return top;
}

/** The popup's title: its head, else the heading it is named after. */
function headOf(pop) {
    const named = pop.matches('[aria-labelledby]') ? pop : pop.querySelector('[aria-labelledby]');
    return pop.querySelector(HEADS) || (named && pop.querySelector(`#${CSS.escape(named.getAttribute('aria-labelledby'))}`));
}

// ---- what the person looks at does not move

/** Where it stands in the popup, without the popup's own opening movement. */
const topIn = (n, pop) => { let y = 0; for (let e = n; e && e !== pop; e = e.offsetParent) y += e.offsetTop + (e === n ? 0 : e.clientTop); return y; };
const footIn = (r) => topIn(r.sheet, r.pop) + r.sheet.offsetHeight;

/** Before the row comes: what stands right under it. A popup that opens while a message shows starts at its top. */
function plan(pop, first, fresh) {
    let under = first;
    while (under && (under === box || !under.getClientRects().length)) under = under.nextElementSibling;
    if (!under) return null;
    let list = under;
    while (list !== pop && !/auto|scroll/.test(getComputedStyle(list).overflowY)) list = list.parentElement;
    let sheet = under;
    while (sheet.parentElement !== pop) sheet = sheet.parentElement;
    if (list === pop || (!fresh && list.scrollTop < 1)) list = null;
    if (list) list.style.overflowAnchor = 'none'; // Chrome keeps a list still by itself too: that would be twice
    const r = { pop, under, sheet, list, moved: 0, sunk: 0, used: 0 };
    count(r);
    return r;
}

/** The popup may have changed, or was scrolled, since the last look: count from how it stands now. */
function count(r) {
    if (!r?.under.isConnected) return;
    r.top = topIn(r.under, r.pop) - r.moved;
    r.foot = footIn(r) - r.sunk;
    if (r.list) { r.at = r.list.scrollTop; r.from = r.at - r.used; }
}

/** Put back what the row pushed: a card in the middle of a wide screen goes up, the rest is scrolled in the list. */
function still(r) {
    if (!r?.under.isConnected) return;
    r.moved = topIn(r.under, r.pop) - r.top;
    r.sunk = footIn(r) - r.foot;
    const up = Math.max(0, Math.min(r.sunk, topIn(r.sheet, r.pop) - 8)); // its title stays on the screen
    r.sheet.style.translate = up > 0.5 ? `0 ${-up}px` : '';
    if (!r.list) return;
    const now = r.list.scrollTop;
    if (now < r.list.scrollHeight - r.list.clientHeight - 1) r.from += now - r.at; // a finger (at its end the list goes along by itself)
    r.list.scrollTop = r.from + r.moved - up;
    r.at = r.list.scrollTop;
    r.used = r.at - r.from;
}

function follow() {
    const r = row;
    const end = performance.now() + SLIDE_MS + 60;
    const step = () => {
        if (row !== r) return;
        still(r);
        if (performance.now() < end) { requestAnimationFrame(step); return; }
        // The box being typed in must not end up behind the row.
        const a = document.activeElement;
        if (r.list?.contains(a) && a.matches('input, textarea, select') && a.getBoundingClientRect().top < r.list.getBoundingClientRect().top) a.scrollIntoView({ block: 'nearest' });
    };
    step();
}

const stop = () => box.getAnimations().forEach((a) => a.cancel());
function slide(open) {
    stop();
    const cs = getComputedStyle(box);
    const frames = [{ height: '0px', marginTop: '0px', opacity: 0 }, { height: cs.height, marginTop: cs.marginTop, opacity: 1 }];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.animate(open ? frames : frames.reverse(), { duration: calm ? 1 : SLIDE_MS, easing: 'ease-out', fill: open ? 'none' : 'forwards' });
    follow();
}

// ---- the box

export const toastBox = () => (box = box || document.getElementById('toastContainer'));

/** Put the box where it belongs now. Called for every message and on every change of the page. */
export function placeToasts() {
    if (!toastBox()) return;
    const pop = box.childElementCount || hold ? topPopup() : null;
    const head = pop && headOf(pop);
    const card = pop && !head ? pop.firstElementChild || pop : null;
    if (!pop) box.style.setProperty('--msg-top', `${Math.max(0, Math.round(document.querySelector('.app-header')?.getBoundingClientRect().bottom || 0))}px`);
    if (head ? box.previousElementSibling === head : card ? card.firstElementChild === box : box.parentNode === document.body) return;

    const old = row;
    count(old);
    stop();
    const fresh = [...box.children].every((m) => Date.now() - (since.get(m) || 0) < 50);
    row = pop ? plan(pop, head ? head.nextElementSibling : card.firstElementChild, fresh) : null;
    // A title that stays on top while the whole card scrolls: the row stays right under it.
    box.style.setProperty('--row-top', `${head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0}px`);
    if (head) head.after(box); else if (card) card.prepend(box); else document.body.append(box);
    box.classList.toggle('in-popup', Boolean(pop));
    still(old); // the popup behind has its room back
    if (old?.list) old.list.style.overflowAnchor = '';
    // The time line goes on, it does not start again in the new place.
    for (const m of box.children) m.style.setProperty('--gone', `${(since.get(m) || Date.now()) - Date.now()}ms`);
    if (row) slide(true);
}

/** A message comes. */
export function addToast(el) {
    count(row);
    hold = false;
    toastBox().style.minHeight = '';
    stop();
    since.set(el, Date.now());
    box.append(el);
    placeToasts();
    if (row) follow();
}

/** A message goes. Its row closes softly, or waits for the next message. */
export function dropToast(el, waiting = false) {
    if (!el || el.classList.contains('is-leaving')) return;
    el.classList.add('is-leaving');
    hold = waiting;
    if (row && waiting) box.style.minHeight = `${box.offsetHeight}px`;
    else if (row && ![...box.children].some((m) => !m.classList.contains('is-leaving'))) { count(row); slide(false); }
    setTimeout(() => { el.remove(); placeToasts(); }, 300);
}
