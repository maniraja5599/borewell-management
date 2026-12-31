// Chittu changes a rate (owner, 31 Dec 2026). Pure, tests/askWants.test.js. The rate card itself is not touched here: the new rates come back.
//   rateChange(card, want) → { rates, label, unit, was, now, more } | { same } | { error }
import { MAX_GRACE_FT, clampGraceFt, normalizeSlabArray } from '../../core/slabEngine.js';
import { PVC5_RATE } from '../../core/boreSize.js';

const BOX = { // what: [label, unit, without a value, most]
    pvc5Rate: ['5 inch casing pipe', 'a ft', PVC5_RATE, 20000], pvc7Rate: ['7 inch casing pipe', 'a ft', 400, 20000], pvc10Rate: ['10 inch casing pipe', 'a ft', 700, 20000],
    boreBataRate: ['Transport (bata)', '', 2000, 500000], oldBoreRate: ['Flushing an old bore', 'a ft', 40, 5000], slabBufferFt: ['Grace feet', 'ft', 5, MAX_GRACE_FT]
};
const MOST = 5000; // ₹ a foot; more than this is a typing mistake
const n2 = (v) => Math.round(Number(v) * 100) / 100;

export function rateChange(card, w) {
    const r = card?.rates; if (!r) return { error: 'There is no rate card yet. Make one in Rates & slabs.' };
    if (w.what === 'hammerOnBill') {
        const had = clampGraceFt(r.slabBufferFt); const ft = w.value ? clampGraceFt(w.ft || had) || 5 : had;
        const was = r.hammerOnBill === true && had > 0 ? `${had} ft` : 'Off'; const now = w.value ? `${ft} ft` : 'Off'; const label = 'Hammer feet on every bill'; const unit = 'word';
        const rates = { ...r, slabBufferFt: ft, hammerOnBill: true }; if (!w.value) delete rates.hammerOnBill;
        return was === now ? { same: true, label, unit, was } : { rates, label, unit, was, now, more: [] };
    }
    const to = (was) => n2(w.by ? was + w.by * w.value : w.value);
    if (BOX[w.what]) {
        const [label, unit, first, most] = BOX[w.what]; const was = Number(r[w.what] ?? first); const now = to(was);
        if (!(now >= 0 && now <= most) || (now === 0 && !['boreBataRate', 'slabBufferFt'].includes(w.what))) return { error: `${label}: type a number up to ${most.toLocaleString('en-IN')}.` };
        return now === was ? { same: true, label, unit, was } : { rates: { ...r, [w.what]: w.what === 'slabBufferFt' ? Math.round(now) : now }, label, unit, was, now, more: [] };
    }
    const slabs = normalizeSlabArray(r.slabRates, r.baseDrillingRate || 90).map((s) => ({ ...s }));
    let i = 0;
    if (w.from > 1) { i = slabs.findIndex((s) => w.from + 1 >= s.start && w.from + 1 <= s.end); if (i < 0) return { error: `This rate card goes up to ${slabs[slabs.length - 1].end} ft. Add the next step in Rates & slabs.` }; }
    const s = slabs[i]; const was = Number(s.rate); const now = to(was); const size = String(card.dia || '6.5"').replace('"', ' inch');
    const label = i ? `${size}, ${s.start} to ${s.end} ft` : `${size}, first ${s.end} ft`;
    if (!(now >= 1 && now <= MOST)) return { error: `A rate is between ₹1 and ₹${MOST.toLocaleString('en-IN')} a foot.` };
    if (now === was) return { same: true, label, unit: 'a ft', was };
    // The first rate moves the ones below it by the same steps, as on the Rates page; a later step moves alone.
    if (i === 0) { const by = now - was; slabs.forEach((x) => { x.rate = Math.max(1, n2(x.rate + by)); }); } else s.rate = now;
    const more = i === 0 ? slabs.slice(1, 4).map((x) => ({ t: `${x.start} to ${x.end} ft`, now: x.rate })) : [];
    return { rates: { ...r, slabRates: slabs, ...(i === 0 ? { baseDrillingRate: now } : {}) }, label, unit: 'a ft', was, now, more };
}
