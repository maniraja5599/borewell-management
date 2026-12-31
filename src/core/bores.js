// Several bores on one bill (owner, 23 Dec 2026: a well rig drills 200, 300 and 500 ft for one party).
//
// While a bill is typed: state.bores = [{ totalDepth, oldBoreDepth, baseDrillingRate, pvc5Length,
// pvc7Length, pvc10Length, bata }] and state.openBore = the one in the boxes. No list, or a list of
// one = a bill with one bore, exactly as before.
//
// On a saved bill: snapshot.bores = the same rows + drillingCost, only when there are two or more.
// The snapshot's own totalDepth, casing feet, drillingCost and bata are the SUMS, so stock, tools,
// diesel and money read one bill as before; only counts ("5 bores") and depth averages ask here.

export const MAX_BORES = 20;
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);

export function cleanBore(b) {
    return {
        totalDepth: Math.round(num(b?.totalDepth)),
        oldBoreDepth: Math.round(num(b?.oldBoreDepth)),
        baseDrillingRate: num(b?.baseDrillingRate),
        pvc5Length: num(b?.pvc5Length),
        pvc7Length: num(b?.pvc7Length),
        pvc10Length: num(b?.pvc10Length),
        bata: num(b?.bata)
    };
}

/** A bore with nothing typed yet is not billed (no bata either) and not saved. */
export const boreHasWork = (b) => num(b?.totalDepth) > 0 || num(b?.oldBoreDepth) > 0
    || num(b?.pvc5Length) > 0 || num(b?.pvc7Length) > 0 || num(b?.pvc10Length) > 0;

/** The rows typed on the bill, damaged rows left out. [] when the bill has one bore. */
export function typedBores(state) {
    const list = Array.isArray(state?.bores) ? state.bores.filter((b) => b && typeof b === 'object') : [];
    return list.length > 1 ? list.slice(0, MAX_BORES).map(cleanBore) : [];
}

/** The bores of a saved bill: two or more rows, else []. */
export const savedBores = (snap) => (Array.isArray(snap?.bores) && snap.bores.length > 1 ? snap.bores.filter(Boolean) : []);

/** How many bores a bill stands for (1 for every ordinary bill). */
export const boreCount = (snap) => savedBores(snap).length || 1;

/** How many bores of the bill a bit or hammer worked in, from this foot to that foot of the whole bill (at least 1). */
export function boresBetween(snap, from, to) {
    let at = 0; let n = 0;
    for (const b of savedBores(snap)) { const end = at + num(b.totalDepth); if (end > from && at < to) n += 1; at = end; }
    return Math.max(1, n);
}

/** Each bore's depth: [200, 300, 500], or [total] for an ordinary bill. */
export const boreDepths = (snap) => {
    const list = savedBores(snap);
    return list.length ? list.map((b) => num(b.totalDepth)) : [num(snap?.totalDepth)];
};

/**
 * Feet really drilled for this bill (owner, 23 Dec 2026: the same everywhere): a new bore = its depth,
 * a re-bore = only the feet below the old bore (300 → 600 ft counts 300; flushing only counts 0).
 * Every total of feet asks here; the depth printed on the bill itself stays the full depth.
 */
export function newFeet(snap) {
    const one = (b) => (snap?.drillingType === 'repair' ? Math.max(0, num(b?.totalDepth) - num(b?.oldBoreDepth)) : num(b?.totalDepth));
    const list = savedBores(snap);
    return list.length ? list.reduce((t, b) => t + one(b), 0) : one(snap);
}

/** The deepest casing pipe of one bore (7″, 10″ or the 5″ of a 4.75″ bore), never more than its depth. */
const casingOf = (b) => Math.min(num(b?.totalDepth), Math.max(num(b?.pvc5Length), num(b?.pvc7Length), num(b?.pvc10Length)));

/**
 * The bores of a bill one after the other, from the first foot to the last (owner, 30 Dec 2026): [{ at, casing, from, to }].
 * at = where the bore starts in the bill, casing = its new feet with casing pipe (the OB hammer drills them),
 * from … to = what the hammer and the bit drill below that. A re-bore: only its new feet.
 */
export function boreRuns(snap) {
    const repair = snap?.drillingType === 'repair';
    const list = savedBores(snap);
    let at = 0;
    return (list.length ? list : [snap]).map((b) => {
        const depth = num(b?.totalDepth);
        const old = repair ? Math.min(depth, num(b?.oldBoreDepth)) : 0;
        const casing = Math.max(0, casingOf(b) - old);
        const run = { at, casing, from: at + old + casing, to: at + depth };
        at += depth;
        return run;
    });
}
/** Feet with casing pipe: they belong to the OB hammer, not to the hammer and the bit. */
export const casingFeet = (snap) => boreRuns(snap).reduce((t, r) => t + r.casing, 0);

/** Feet on the bill: the feet drilled and the hammer feet the rate card adds (owner, 31 Dec 2026). */
export const billFeet = (snap) => (num(snap?.totalDepth) > 0 ? num(snap.totalDepth) + num(snap.hammerFt) : 0);

/** As the bill says it: "3 bores · 1,000 ft" / "300 ft" / "" */
export const depthText = (snap) => feetText(snap, billFeet(snap));
/** The same with only the feet really drilled (profit, hired rigs). */
export const drilledText = (snap) => feetText(snap, num(snap?.totalDepth));

function feetText(snap, feet) {
    const ft = Math.round(feet);
    const n = savedBores(snap).length;
    if (!ft) return n ? `${n} bores` : '';
    return `${n ? `${n} bores · ` : ''}${n ? ft.toLocaleString('en-IN') : ft} ft`;
}

/** The slab rows of a bill in bores: [{ n, depth, cost, slabs }] (n null for an ordinary bill). */
export function slabGroups(snap) {
    const slabs = Array.isArray(snap?.slabDetails) ? snap.slabDetails : [];
    const list = savedBores(snap);
    if (!list.length) return [{ n: null, depth: billFeet(snap), cost: num(snap?.drillingCost), slabs }];
    return list.map((b, i) => ({ n: i + 1, depth: billFeet(b), cost: num(b.drillingCost), slabs: slabs.filter((s) => s.bore === i + 1) }));
}

/** "Bore 2 · 1–200 ft" → "1–200 ft" (under a "Bore 2" heading the name is not said twice). */
export const plainRange = (range) => String(range || '').replace(/^Bore \d+ · /, '');

/** "(3 bores × ₹1,000)" when every bore has the same bata, "(3 bores)" when not, '' for one bore. */
export function bataNote(snap) {
    const list = savedBores(snap);
    if (!list.length) return '';
    const same = list.every((b) => num(b.bata) === num(list[0].bata));
    return same ? `(${list.length} bores × ₹${num(list[0].bata).toLocaleString('en-IN')})` : `(${list.length} bores)`;
}
