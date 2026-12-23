/**
 * Put the cursor in a box a moment later (a list or popup is still closing).
 * If the person was faster and already typed there, or is already in another box, nothing is
 * touched: selecting the text again made the next key wipe the first digits (400 became 00).
 */
const isBox = (e) => Boolean(e && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName));

/** May the cursor still be moved to `box`? `was` = how things were when the move was planned. */
export function mayFocus(box, was, active) {
    if (!box || box.value !== was.value) return false;
    return active === box || active === was.active || !isBox(active);
}

export function focusSoon(box, ms, { select = false } = {}) {
    if (!box) return;
    const was = { value: box.value, active: document.activeElement };
    setTimeout(() => {
        if (!mayFocus(box, was, document.activeElement)) return;
        box.focus();
        if (select) { try { box.select(); } catch { /* a date box cannot be selected */ } }
    }, ms);
}
