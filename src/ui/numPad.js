// DrillRig's own number pad for every number box (owner, 23 Dec 2026: "wherever we type numbers, our own
// keypad, and typing must be fast"). On a finger phone a tap on a number box opens this pad at the bottom
// of the screen instead of the phone's keyboard. The box keeps the focus and stays the one place for the
// value: the pad only types into it, so every rule on that box works as before. A computer is not changed.
//   Which boxes: type number, or inputmode numeric / decimal, or a phone number.
//   data-save="id of the Save button": instead of the top line that button stands above the keys (Record payment, owner, 1 Jan 2027).
//   data-zero="1": a number may start with 0 (the last 2 digits of the hour meter).
//   Not: the New Bill boxes with their own keypad box (drillPad.js), your own mobile and the SMS code (the
//   phone fills those), data-pad="off". data-pad="signed" adds the "− / +" key (a count change may be minus).
import { el } from './sheet.js';
import { digitLimit } from './typeLimit.js';
import { moneyWords } from './moneyBox.js';
import { fastBtn } from './fastBtn.js';
import { pushBack } from './backGuard.js';
import { POPUP_SEL } from './scrollLock.js';
import { pageScrollBy } from './pageScroll.js';

const SEL = 'input[type="number"], input[inputmode="numeric"], input[inputmode="decimal"], input[type="tel"], input[data-np]';
const FRESH = SEL.split(', ').slice(0, 4).map((s) => `${s}:not([data-np])`).join(', ');
const INPUT_WAIT = 60; // sums run once for quick presses, not for each key

/** Is this a box our pad types into? */
export function isPadBox(n) {
    if (!n?.matches?.(SEL) || n.disabled || n.readOnly || n.dataset.pad === 'off') return false;
    if (n.inputMode === 'none' && !n.dataset.np) return false; // has its own keypad box
    if (/^(tel|one-time-code)/.test(n.autocomplete || '')) return false;
    if (n.type === 'tel' && n.maxLength > 20) return false; // several numbers in one box (a mobile box takes 20: a pasted number with its code)
    return true;
}

/** No phone keyboard on this box. inputmode none is for iPhone; Chrome on Android still opens its keyboard
    on number and phone boxes with that, and listens only to the second one (seen on a real phone). */
function take(b) {
    if (!b.dataset.np) b.dataset.np = b.inputMode || 'numeric';
    b.inputMode = 'none';
    b.setAttribute('virtualkeyboardpolicy', 'manual');
}

/** The text after one key. `max` = most characters; whole numbers have no point. */
export function pressKey(text, key, { decimal = false, max = 10, fresh = false, zero = false } = {}) {
    if (key === '⌫') return text.slice(0, -1); // one digit, also as the first key (owner, 25 Dec 2026: it cleared the whole number)
    if (key === '−') return text.startsWith('-') ? text.slice(1) : `-${text}`;
    const base = fresh ? '' : text;
    if (key === '.') return !decimal || base.includes('.') || base.length + 1 > max ? base : `${base === '' || base === '-' ? `${base}0` : base}.`;
    if (key === '00' && !zero && /^-?0?$/.test(base)) return base;
    const next = base === '0' && !zero ? key : base + key; // zero: a phone number may start with 0
    return next.replace('-', '').length > max ? base : next;
}

const clean = (b) => String(b.value ?? '').replace(b.type === 'tel' ? /\D/g : /[^\d.-]/g, '');

function labelOf(n) {
    const aria = n.getAttribute('aria-label');
    if (aria) return aria;
    const lab = n.labels?.[0];
    // Only the words before the box: a line under it is a hint. Else the question on top of the popup.
    const own = lab && ([...lab.childNodes].find((c) => c.textContent.trim() && !c.contains?.(n) && !(n.compareDocumentPosition(c) & 4))?.textContent || (lab.contains(n) ? '' : lab.textContent));
    const text = (own || n.closest('.rw-body')?.querySelector('h5')?.textContent || n.placeholder || 'Number').replace(/\s+/g, ' ').trim();
    return text.length > 34 ? `${text.slice(0, 33)}…` : text;
}

// Next / Done work when the finger lifts. Right after a quick key the phone can take the second tap as a
// "double tap" and send no click at all.
function upBtn(b, fn) {
    let at = 0;
    const run = () => { if (Date.now() - at < 500) return; at = Date.now(); fn(); };
    b.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') setTimeout(run, 30); });
    b.addEventListener('click', run);
}

let pad = null; // { box, text, fresh, start, ... } while open

function build() {
    const small = el('small');
    const num = el('strong');
    const words = el('em');
    const next = el('button', { type: 'button', class: 'np-next', text: 'Next' });
    const done = el('button', { type: 'button', class: 'np-done', text: 'Done' });
    const sign = el('button', { type: 'button', class: 'np-sign', text: '− / +', 'aria-label': 'Minus or plus' });
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => fastBtn(el('button', {
        type: 'button', class: `ap-key${k === '⌫' ? ' is-back' : ''}`, 'data-k': k, text: k, 'aria-label': k === '⌫' ? 'Delete one digit' : k === '.' ? 'Point' : k
    }), () => press(k === '.' && !pad?.decimal ? '00' : k)));
    const save = el('button', { type: 'button', class: 'np-save', hidden: true });
    const top = el('div', { class: 'np-top' }, [el('div', { class: 'np-show', 'aria-live': 'polite' }, [small, num, words]), sign, next, done]);
    const root = el('div', { class: 'np-pad', role: 'group', 'aria-label': 'Number pad' }, [top, save, el('div', { class: 'ap-keys' }, keys)]);
    // The box keeps the focus while a key is pressed.
    root.addEventListener('mousedown', (e) => e.preventDefault());
    fastBtn(sign, () => press('−'));
    upBtn(next, () => { const n = nextBox(pad?.box); if (n) n.focus({ preventScroll: true }); else close(); });
    upBtn(done, () => close());
    upBtn(save, () => { // the page may draw itself again while it hears the number: the button is looked up each time
        const id = pad?.box.dataset.save; const now = () => (id ? document.getElementById(id) : null);
        if (!now()) return; tell(); if (!now() || now().disabled) return; close(); now()?.click();
    });
    return { root, top, save, small, num, words, next, sign, point: keys[9] };
}
let ui = null;
/** The Save button this box stands for, and its words on the pad. */
const saveOf = () => (pad?.box.dataset.save ? document.getElementById(pad.box.dataset.save) : null);
function paintSave() {
    const b = saveOf();
    ui.top.hidden = Boolean(b); ui.save.hidden = !b;
    if (b) { ui.save.textContent = b.textContent.trim(); ui.save.disabled = b.disabled; }
}

function paint() {
    const t = pad.text;
    const [whole, rest] = t.replace('-', '').split('.');
    const shown = pad.money && /^\d{4,}$/.test(whole) ? Number(whole).toLocaleString('en-IN') : whole;
    ui.num.textContent = t ? `${t.startsWith('-') ? '−' : ''}${shown}${rest === undefined ? '' : `.${rest}`}` : '0';
    ui.words.textContent = pad.box.dataset.money ? moneyWords(t) : ''; // "Fifty lakh rupees"
    paintSave();
    ui.num.className = `${t ? '' : 'is-empty'}${pad.fresh && t ? ' is-fresh' : ''}`.trim();
    // The words line came or went: the pad is taller now, so the popup makes room again (1 Jan 2027: it hid the edge of Save).
    if (pad.box.dataset.money && pad.high && ui.root.offsetHeight !== pad.high) fit();
}

function press(k) {
    if (!pad) return;
    if (!pad.box.isConnected && !again()) { close(); return; }
    pad.text = pressKey(pad.text, k, pad);
    pad.fresh = false;
    const b = pad.box;
    b.dataset.freshFocus = '0';
    // A number box cannot hold "12." or "-": it keeps "12" till the next digit comes.
    b.value = b.type === 'number' ? (pad.text === '-' ? '' : pad.text.replace(/\.$/, '')) : pad.text;
    paint();
    clearTimeout(pad.timer);
    pad.timer = setTimeout(tell, INPUT_WAIT);
}

/** Tell the app about the new number (its sums run now). */
function tell() {
    if (!pad?.timer) return;
    clearTimeout(pad.timer); pad.timer = 0;
    pad.typed = true;
    const b = pad.box;
    pad.mine = true;
    b.dispatchEvent(new Event('input', { bubbles: true }));
    if (!pad) return;
    pad.mine = false;
    if (!b.isConnected) { again(); return; }
    sync();
}

/** The box may have changed the number itself (a cap, or a paste): show what it holds. */
function sync() {
    const held = clean(pad.box);
    if (held !== pad.text && held !== pad.text.replace(/\.$/, '') && !(pad.text === '-' && !held)) { pad.text = held; }
    paint();
}

/** The form was drawn again while typing: go on in the same box of the new form. */
function again() {
    const b = pad.box.id && document.getElementById(pad.box.id);
    if (!b || !isPadBox(b)) return false;
    pad.box = b;
    take(b);
    b.focus({ preventScroll: true });
    return true;
}

/** Leaving the box: the number is final (the phone's keyboard sends this event by itself). */
function settle() {
    if (!pad) return;
    tell();
    if (pad?.typed) { pad.typed = false; pad.box.dispatchEvent(new Event('change', { bubbles: true })); }
}

const onScreen = (n) => n.getClientRects().length > 0;
function nextBox(b) {
    if (!b) return null;
    const scope = b.closest(POPUP_SEL) || b.closest('[id^="tab-"]') || document.body;
    const all = [...scope.querySelectorAll('input')].filter((n) => n === b || (isPadBox(n) && onScreen(n)));
    return all[all.indexOf(b) + 1] || null;
}

function fit() {
    if (!pad) return;
    const root = document.documentElement;
    const vv = window.visualViewport;
    // An iPhone has no keyboard under our pad, but it can go on giving the old small height: the pad then stood too high.
    ui.root.style.bottom = `${vv && !root.classList.contains('ios-device') ? Math.max(0, Math.round(window.innerHeight - vv.offsetTop - vv.height)) : 0}px`;
    pad.high = ui.root.offsetHeight;
    root.style.setProperty('--np-h', `${pad.high}px`);
    root.classList.add('np-open');
    root.classList.toggle('np-has-save', Boolean(saveOf())); // the page's own Save hides: the same button stands above the keys
    window.visualViewport?.dispatchEvent(new Event('scroll')); // kbFit: popups fit above the pad
    requestAnimationFrame(() => requestAnimationFrame(reveal));
}

/** Bring the box above the pad: its own scrolling list first, then the page. */
function reveal() {
    if (!pad?.box.isConnected) return;
    const b = pad.box;
    const low = ui.root.getBoundingClientRect().top - 14;
    let over = b.getBoundingClientRect().bottom - low;
    for (let n = b.parentElement; n && n !== document.body && over > 0; n = n.parentElement) {
        if (n.scrollHeight - n.clientHeight > 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) {
            n.scrollTo({ top: n.scrollTop + over, behavior: 'instant' });
            over = b.getBoundingClientRect().bottom - low;
        }
    }
    if (over > 0 && !b.closest(POPUP_SEL)) pageScrollBy({ top: over, behavior: 'instant' });
}

function open(b) {
    if (pad?.box === b) return;
    settle();
    ui = ui || build();
    take(b);
    const mode = b.dataset.np;
    navigator.virtualKeyboard?.hide?.(); // it was open for the name box before this one
    const text = clean(b);
    // No mobile number has more than 15 digits. A number with parts: two more digits and the point.
    const max = b.type === 'tel' ? Math.min(b.maxLength > 0 ? b.maxLength : 13, 15) : (b.type === 'number' || b.dataset.moneyOn) && mode === 'decimal' ? Math.min(digitLimit(b) + 3, 10) : digitLimit(b);
    const label = labelOf(b);
    pad = {
        box: b, text, max, zero: b.type === 'tel' || max > 10 || b.dataset.zero === '1', decimal: mode === 'decimal', timer: 0, typed: false,
        // A short number: the first key writes a new one. A long one (phone, Aadhaar): goes on at the end.
        fresh: b.type !== 'tel' && max <= 12 && text.length < 9,
        money: Boolean(b.dataset.money) || b.type !== 'tel' && /₹|rupee|amount|price|cost|paid|rate|salary|wage/i.test(`${label} ${b.id}`),
        release: pad?.release || pushBack(() => close())
    };
    ui.small.textContent = label;
    ui.point.textContent = pad.decimal ? '.' : '00';
    ui.point.setAttribute('aria-label', pad.decimal ? 'Point' : '00');
    ui.sign.hidden = b.dataset.pad !== 'signed';
    ui.next.hidden = !nextBox(b);
    paint();
    // A moment later: the same tap still has to land on the box, and the pad moves the popup up.
    setTimeout(() => { if (!pad) return; if (!ui.root.isConnected) document.body.append(ui.root); fit(); }, ui.root.isConnected ? 0 : 30);
}

export function closeNumPad() { close(); }
function close() {
    if (!pad) return;
    settle();
    if (!pad) return; // the form closed itself on the new number
    const { box, release } = pad;
    pad = null;
    release();
    ui.root.remove();
    document.documentElement.classList.remove('np-open', 'np-has-save');
    window.visualViewport?.dispatchEvent(new Event('scroll'));
    if (document.activeElement === box) box.blur();
}

export function initNumPad() {
    if (initNumPad.done || typeof matchMedia !== 'function' || !matchMedia('(pointer: coarse)').matches) return;
    initNumPad.done = true;
    const boxFor = (t) => (t?.closest?.('.np-pad') ? null : t?.matches?.('input') ? t : t?.closest?.('label')?.control);
    // Every number box is marked as soon as it is on the page. At the tap it is too late: a real phone then
    // opens its own keyboard as well (seen on the owner's phone, 23 Dec 2026).
    let queued = false;
    const mark = () => {
        queued = false;
        for (const b of document.querySelectorAll(FRESH)) if (isPadBox(b)) take(b);
    };
    new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(mark); } }).observe(document.body, { childList: true, subtree: true });
    mark();
    document.addEventListener('focusin', (e) => { if (isPadBox(e.target)) open(e.target); });
    // focusout: the number is final now; the pad goes a moment later, so a tap on Save still lands on Save.
    document.addEventListener('focusout', (e) => {
        if (!pad || e.target !== pad.box) return;
        settle();
        setTimeout(() => { if (pad && document.activeElement !== pad.box) close(); }, 80);
    });
    // iPhone: a button does not take the focus, so look at taps too.
    document.addEventListener('click', (e) => {
        if (!pad || e.target.closest?.('.np-pad')) return;
        const b = boxFor(e.target);
        if (b === pad.box) { if (pad.fresh && pad.seen) { pad.fresh = false; paint(); } pad.seen = true; return; } // second tap: go on at the end
        if (b && isPadBox(b)) return;
        settle();
        const was = pad?.box;
        setTimeout(() => { if (pad && pad.box === was) close(); }, 80);
    }, true);
    // A paste, or a real keyboard: the pad shows the same number.
    document.addEventListener('input', (e) => {
        if (!pad || pad.mine || e.target !== pad.box) return;
        pad.fresh = false;
        pad.text = clean(pad.box);
        paint();
    });
    document.addEventListener('keydown', (e) => { if (pad && e.target === pad.box && e.key === 'Escape') close(); }, true);
    window.visualViewport?.addEventListener('resize', fit);
}
