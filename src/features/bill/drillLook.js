// New Bill step 2 · Drilling & Casing (owner, 21 Dec 2026, canvas "New Bill final" boards F06–F11).
// Pure helpers for what the card says: the slab line, the simple slab lines, "Deeper: ₹100, ₹120"
// and pipe counts. No DOM here.

import { billFeet } from '../../core/bores.js';

const r = (v) => Math.round(Number(v) || 0);
const inr = (n) => `₹${r(n).toLocaleString('en-IN')}`;

/** "1 pipe", "2 pipes", "5.5 pipes" (one decimal at most). */
export function pipesText(ft, pipeFt = 20) {
    const p = pipeFt > 0 ? Math.round((Number(ft) || 0) / pipeFt * 10) / 10 : 0;
    return `${p.toLocaleString('en-IN')} pipe${p === 1 ? '' : 's'}`;
}

/**
 * The one line under Depth / Rate and the simple lines it opens to.
 * "500 ft · 3 slabs" → First 300 ft × ₹90, Next 100 ft × ₹100, …
 * New bore only: Re-Bore shows its own lines (reboreBox.js), so this returns null for it.
 * @returns {{ title: string, total: number, rows: {label: string, amount: number}[] } | null}
 */
export function slabLines(res) {
    const details = res?.slabDetails || [];
    const depth = r(billFeet(res));
    if (!(depth > 0) || !details.length || res.drillingType === 'repair') return null;
    const total = details.reduce((a, d) => a + (Number(d.cost) || 0), 0);
    const n = details.length;
    return {
        title: `${depth} ft · ${n} slab${n === 1 ? '' : 's'}`,
        total: r(total),
        rows: details.map((d, i) => ({ label: `${i === 0 ? 'First' : 'Next'} ${r(d.depth)} ft × ${inr(d.rate)}`, amount: r(d.cost) }))
    };
}

/**
 * "Deeper: ₹100, ₹120": the next slab rates after the first one, so the owner sees the rate
 * goes up as the bore goes down. Uses the slabs this bill reaches; with no depth yet, the next two.
 * @param {Array<{rate:number}>} slabs effective slabs (rate already moved with − / +)
 */
export function deeperText(slabs, res) {
    const used = (res?.slabDetails || []).filter((d) => d.slabIndex >= 0);
    let rates;
    if (used.length > 1) rates = used.slice(1).map((d) => d.rate);
    else if (used.length === 1) rates = [];
    else rates = (slabs || []).slice(1, 3).map((s) => s.rate);
    const uniq = [...new Set(rates.map(r).filter((v) => v > 0))];
    if (!uniq.length) return '';
    const shown = uniq.slice(0, 3).map(inr).join(', ');
    return `Deeper: ${shown}${uniq.length > 3 ? ' …' : ''}`;
}
