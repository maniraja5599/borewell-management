// Every box you type in has an end (owner, 29 Dec 2026). A box says its own with maxlength; one that says nothing gets it here.
// A browser does not look at maxlength in a number box, so the digits are counted here (computer keyboard, paste) and in numPad.js (phone).
// What was saved before with more letters stays as it is: it can be made shorter, not longer.
const TEXT = 100, SEARCH = 60, EMAIL = 120, LONG = 500, DIGITS = 9;
const isNumber = (b) => b.type === 'number' || Boolean(b.dataset?.moneyOn) || (b.type === 'text' && /^(numeric|decimal)$/.test(b.inputMode || ''));

/** How many letters a text box takes; 0 = this box is not for us (it has its own rule). */
export function textLimit(b) {
    if (b.readOnly || b.dataset?.limit === 'own') return 0;
    if (b.maxLength > 0) return b.maxLength;
    if (b.tagName === 'TEXTAREA') return LONG;
    return { search: SEARCH, email: EMAIL, text: TEXT, url: TEXT }[b.type] || 0;
}

/** How many digits a number box takes in front of the point. max="2500" = 4 digits. */
export function digitLimit(b) {
    if (b.dataset?.digits) return Number(b.dataset.digits); // a money box: its commas are not counted (moneyBox.js)
    if (b.maxLength > 0) return b.maxLength;
    const max = Math.abs(Number(b.max));
    return b.max && max >= 1 ? String(Math.floor(max)).length : DIGITS;
}

/** Is the new number too long? A saved one that was already longer can be made shorter. */
export function tooLong(now, before, limit) {
    const digits = (v) => String(v ?? '').replace(/[-,\s]/g, '').split('.')[0].length;
    const parts = (v) => (String(v ?? '').split('.')[1] || '').length;
    return (digits(now) > limit && digits(now) > digits(before)) || (parts(now) > 3 && parts(now) > parts(before));
}

export function initTypeLimit(say = () => {}) {
    if (initTypeLimit.done) return;
    initTypeLimit.done = true;
    let told = null; // the message comes once for each time a box is opened
    const tell = (b, n, what) => { if (told === b) return; told = b; say(`This box takes up to ${n} ${what}.`); };
    const isBox = (b) => b?.matches?.('input, textarea');
    let before = '';
    document.addEventListener('focusin', (e) => {
        const b = e.target;
        if (!isBox(b)) return;
        told = null;
        before = b.value;
        if (!isNumber(b) && !(b.maxLength > 0)) { const n = textLimit(b); if (n) b.maxLength = n; }
    }, true);
    document.addEventListener('beforeinput', (e) => {
        const b = e.target;
        if (!isBox(b)) return;
        before = b.value;
        if (isNumber(b) || !/^insert/.test(e.inputType || '') || !(b.maxLength > 15) || b.value.length < b.maxLength) return;
        const was = b.value;
        setTimeout(() => { if (b.value === was) tell(b, b.maxLength, 'letters'); }, 0); // full: say why nothing comes
    }, true);
    // First of all (capture): the sums of the page never see the number that is too long.
    document.addEventListener('input', (e) => {
        const b = e.target;
        if (!e.isTrusted || !isBox(b) || !isNumber(b)) return;
        const n = digitLimit(b);
        if (tooLong(b.value, before, n)) { b.value = before; tell(b, n, 'digits'); }
    }, true);
}
