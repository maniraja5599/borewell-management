// 4.75" bores (owner, 23 Dec 2026): a small rig drilling inside / beside a well has its own rates.
// Choosing 4.75" on New Bill brings its rate card: ₹130 till 200 ft, then +10, +20, +50, +100 for
// each 100 ft till 600 ft; bata ₹1,000; 5" casing ₹300, 7" casing ₹400.
import { savedBores } from './bores.js';

export const SMALL_DIA = '4.75"';
export const SMALL_CARD_ID = 'rp_475';
export const PVC5_NAME = '5" Casing Pipe';
export const PVC5_RATE = 300;
export const SMALL_BASE = 130;
export const SMALL_BASE_STEP = 5;
export const SMALL_BATA = 1000;
export const SMALL_STEPS = [10, 20, 50, 100];

export function smallSlabs(base = SMALL_BASE) {
    let rate = base;
    let start = 1;
    return [0, ...SMALL_STEPS].map((up, i) => {
        rate += up;
        const span = i === 0 ? 200 : 100;
        const end = start + span - 1;
        const row = { start, end, span, rangeStr: `${String(start).padStart(3, '0')}-${end} ft`, rate };
        start = end + 1;
        return row;
    });
}

/** The ready 4.75" card. from: the company's rates, for what the size does not change (GST, grace, flushing, 10"). */
export function smallCard(from = {}, base = SMALL_BASE) {
    const n = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
    return {
        id: SMALL_CARD_ID,
        name: '4.75" well bore',
        isDefault: false,
        dia: SMALL_DIA,
        rates: {
            baseDrillingRate: base,
            oldBoreRate: n(from.oldBoreRate, 40),
            pvc5Rate: PVC5_RATE,
            pvc7Rate: 400,
            pvc10Rate: n(from.pvc10Rate, 700),
            boreBataRate: SMALL_BATA,
            slabBufferFt: n(from.slabBufferFt, 5),
            ...(from.hammerOnBill === true ? { hammerOnBill: true } : {}),
            gstPercentage: n(from.gstPercentage, 18),
            slabRates: smallSlabs(base)
        }
    };
}

/** Does this pipe name mean a 5" / 10" pipe? ('5"', "5''", '5”', '5 inch') */
const isInch = (name, inch) => new RegExp(`(^|[^\\d.])${inch}\\s*(["”″]|''|’’|in\\b|inch)`, 'i').test(String(name || '').normalize('NFKC'));

/** The separate 5" box is for companies whose two pipes are not a 5" already. */
export const ownsFiveInch = (name1, name2) => isInch(name1, 5) || isInch(name2, 5);
export const isTenInch = (name) => isInch(name, 10);

/** − / + on the Rate box: ₹5 for 4.75" bores, ₹1 for the others. */
export const rateStep = (dia) => (dia === SMALL_DIA ? SMALL_BASE_STEP : 1);

/** Depth box, − / + : an empty box starts at 200 ft for 4.75" bores (owner, 23 Dec 2026), around 500 ft for the others. */
export const SMALL_START_FT = 200;
export const stepDepth = (cur, step, dia) => (cur > 0 ? cur + step : dia === SMALL_DIA ? SMALL_START_FT : 500 + step);

/** A card made for one bore size, not picked as the company's default. */
export const isSizeOnlyCard = (profiles, id) => Boolean(id && (profiles || []).some((p) => p && p.id === id && p.dia && !p.isDefault));

/** Is this ladder the app's own sample (same feet, same steps, any base)? Then the company never set its slabs. */
export function isSampleLadder(slabs, sample) {
    if (!Array.isArray(slabs) || !slabs.length) return true;
    return slabs.every((s, i) => {
        const d = sample[i];
        return d && Number(s.end) === d.end && Number(s.rate) - Number(slabs[0].rate) === d.defaultRate - sample[0].defaultRate;
    });
}

/**
 * What the first tap on 4.75" does for this company:
 *   null  it already bills 4.75" bores with its own slabs: nothing is changed
 *   card  a new 4.75" card; its base and bata come from its last 4.75" bill when it has one
 */
export function firstSmallCard({ rates, bills = [], sample }) {
    let last = null;
    for (const b of bills) {
        const s = b?.snapshot;
        if (!s || b.deleted || s.boreDia !== SMALL_DIA || !(Number(s.totalDepth) > 0)) continue;
        if (!last || String(b.billDate || '') > String(last.billDate || '')) last = b;
    }
    if (last && !isSampleLadder(rates?.slabRates, sample)) return null;
    const card = smallCard(rates, SMALL_BASE);
    const base = Number(last?.snapshot.baseDrillingRate) || 0;
    const bata = Number(savedBores(last?.snapshot).find((b) => Number(b.bata) > 0)?.bata ?? last?.snapshot.boreBataCost) || 0; // several bores: the bill's bata is all of them together
    // 90 and 2,000 are the app's own first numbers, not a price the company chose.
    if (base > 0 && base !== sample[0].defaultRate) return { ...card, rates: { ...card.rates, baseDrillingRate: base, slabRates: smallSlabs(base), boreBataRate: bata > 0 && bata !== 2000 ? bata : SMALL_BATA } };
    return card;
}
