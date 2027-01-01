// Which bit for the next bore? (owner's pick A, 1 Jan 2027: "when there is one more bit, say which one to use"). The bit with the
// least feet left that is still enough for the bore: so an old one is finished before a new one is started. Pure: no DOM.
import { WEAR_MM } from './workMath.js';

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const round100 = (n) => Math.round(n / 100) * 100;
export const USUAL_FT = 500; // no bore yet to learn from

/** What this rig usually drills: the middle one of its last bores. feet = newest first. */
export function usualFeet(feet) {
    const l = (feet || []).filter((f) => f > 0).slice(0, 15).sort((a, b) => a - b);
    return l.length ? l[Math.floor(l.length / 2)] : USUAL_FT;
}

/** Feet a bit drills for each mm it gets smaller: from its own bores when it lost 1 mm or more on 500 ft or more, else half a mm for a usual bore. */
export function feetPerMm(points, { newMm = null, usual = USUAL_FT } = {}) {
    const list = (points || []).filter((p) => num(p.mm) !== null);
    if (list.length) {
        const from = num(newMm) ?? num(list[0].mm);
        const lost = from - num(list.at(-1).mm);
        // the bores before the last measuring: a size is measured before the bit goes in; bores after it (no size typed) tell nothing yet
        const done = points.slice(num(newMm) !== null ? 0 : points.indexOf(list[0]), points.indexOf(list.at(-1))).reduce((n, p) => n + (Number(p.ft) || 0), 0);
        if (lost >= 1 && done >= 500) return done / lost;
    }
    return usual / WEAR_MM;
}

/** Feet left before the owner's warning size, to the next hundred. mm = the size it goes in with now. */
export const feetLeft = (mm, { warnMm, perMm }) => (num(mm) === null ? null : Math.max(0, round100((Number(mm) - warnMm) * perMm)));

/**
 * suggestBit([{ id, mm, left }], need) → the same rows, the best first, each with { best, enough, why }; [] when there is none.
 * Enough = as many feet left as the bore needs.
 */
export function suggestBit(bits, need) {
    const rows = (bits || []).filter((b) => num(b.left) !== null).map((b) => ({ ...b, enough: b.left >= need && b.left > 0 }));
    if (!rows.length) return [];
    const ok = rows.filter((b) => b.enough).sort((a, b) => a.left - b.left || a.mm - b.mm);
    const no = rows.filter((b) => !b.enough).sort((a, b) => b.left - a.left || b.mm - a.mm);
    const ft = `${Math.round(need).toLocaleString('en-IN')} ft`;
    return [
        ...ok.map((b, i) => ({ ...b, best: i === 0, why: i === 0 ? (ok.length > 1 ? 'Enough for this bore, and it is finished before the bigger one' : 'Enough for this bore') : 'Keep it for a deep bore' })),
        ...no.map((b, i) => ({ ...b, best: !ok.length && i === 0, why: b.left <= 0 ? 'At your warning size' : !ok.length && i === 0 ? `The most feet left. It may be too little for ${ft}: take one more bit along` : `Too little for ${ft}. Good for a short bore` }))
    ];
}
