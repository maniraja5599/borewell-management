// Payment modes the owner can add, rename and remove (owner, 8 Dec 2026, option C: "+ Other" while
// paying, long-press a chip to rename or remove). Saved in the company profile (brand.paymentModes),
// so every phone of the business sees the same list. A payment keeps the mode name it was saved
// with: renaming or removing a mode never changes old payments, bills or reports.
// Each mode is "cash in hand" or "to account": Cash in hand (Expenses & cash) counts only the first.

export const BUILTIN_MODES = Object.freeze([
    { label: 'Cash', cash: true },
    { label: 'UPI', cash: false },
    { label: 'Bank', cash: false },
    { label: 'Cheque', cash: false }
]);
const MAX_MODES = 12;
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();
const RESERVED = ['advance', 'discount', 'paid to rig'];

/** The business's modes: Cash always first and always cash in hand. */
export function paymentModes(brand) {
    const src = Array.isArray(brand?.paymentModes) && brand.paymentModes.length ? brand.paymentModes : BUILTIN_MODES;
    const out = [{ label: 'Cash', cash: true }];
    for (const m of src) {
        const label = clean(m?.label);
        if (!label || out.some((x) => same(x.label, label)) || RESERVED.includes(label.toLowerCase())) continue;
        out.push({ label, cash: m.cash === true });
        if (out.length >= MAX_MODES) break;
    }
    return out;
}

/** Is money taken with this mode counted in cash in hand? */
export function modeIsCash(brand, label) {
    if (same(label, 'Cash')) return true;
    return paymentModes(brand).some((m) => same(m.label, label) && m.cash);
}

export function addMode(list, label, cash) {
    const n = clean(label);
    if (!n) return { error: 'Type the name of the mode.' };
    if (RESERVED.includes(n.toLowerCase())) return { error: `"${n}" is used by the app. Pick another name.` };
    if (list.some((m) => same(m.label, n))) return { error: `${n} is already there.` };
    if (list.length >= MAX_MODES) return { error: `Up to ${MAX_MODES} modes. Remove one first.` };
    return { list: [...list, { label: n, cash: cash === true }], label: n };
}

export function renameMode(list, from, to) {
    const n = clean(to);
    if (same(from, 'Cash')) return { error: 'Cash cannot be renamed: Cash in hand counts it.' };
    if (!n) return { error: 'Type a name.' };
    if (RESERVED.includes(n.toLowerCase())) return { error: `"${n}" is used by the app. Pick another name.` };
    if (!same(from, n) && list.some((m) => same(m.label, n))) return { error: `${n} is already there.` };
    return { list: list.map((m) => (same(m.label, from) ? { ...m, label: n } : m)), label: n };
}

export function setModeCash(list, label, cash) {
    if (same(label, 'Cash')) return { list };
    return { list: list.map((m) => (same(m.label, label) ? { ...m, cash: cash === true } : m)) };
}

export function removeMode(list, label) {
    if (same(label, 'Cash')) return { error: 'Cash cannot be removed: Cash in hand counts it.' };
    return { list: list.filter((m) => !same(m.label, label)) };
}

/** Quick amount chips: all that is left, then the two round amounts just below it. */
const ROUND = [['1l', 100000], ['50k', 50000], ['25k', 25000], ['10k', 10000], ['5k', 5000], ['2k', 2000], ['1k', 1000], ['500', 500]];
export function quickAmounts(room) {
    const r = Math.max(0, Math.round(Number(room) || 0));
    return [
        { key: 'full', label: `Full ₹${r.toLocaleString('en-IN')}`, amount: r, off: r <= 0 },
        ...ROUND.filter(([, n]) => n < r).slice(0, 2).map(([key, n]) => ({ key, label: `₹${n.toLocaleString('en-IN')}`, amount: n, off: false }))
    ];
}
