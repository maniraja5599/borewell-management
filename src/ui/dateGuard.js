// A date box with a last day (max = today) keeps to it. An iPhone lets any day be picked, and a computer any
// day be typed, so tomorrow's date could be saved on a purchase or a pipe count (24 Dec 2026).
import { todayYmd } from '../features/workers/workersMath.js';

/** The day to keep: the typed one, or today when it is after the last day. A popup left open past midnight still takes the new day. */
export function keepDay(value, max, today = todayYmd()) {
    return value && max && value > max && value > today ? today : value;
}

export function initDateGuard(say = () => {}) {
    if (initDateGuard.done || typeof document === 'undefined') return;
    initDateGuard.done = true;
    /** true = the day was put back to today. */
    const check = (b) => {
        if (!b?.matches?.('input[type="date"][max]')) return false;
        const day = keepDay(b.value, b.max);
        if (day === b.value) return false;
        b.value = day;
        say('The date cannot be in the future.');
        return true;
    };
    const finger = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    // A phone's date wheel: at once, before the form reads it. A computer: when the typing is over (a half typed date may look later).
    if (finger) document.addEventListener('change', (e) => check(e.target), true);
    // A computer opened the calendar only from the small picture in the box, and on the bill's date nobody sees that one.
    else document.addEventListener('click', (e) => {
        const b = e.target;
        if (!b?.matches?.('input[type="date"]') || b.disabled || b.readOnly) return;
        try { b.showPicker(); } catch { /* an old browser: its own way */ }
    }, true);
    const over = (b) => { if (check(b)) b.dispatchEvent(new Event('change', { bubbles: true })); };
    document.addEventListener('focusout', (e) => over(e.target), true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter') over(e.target); }, true);
}
