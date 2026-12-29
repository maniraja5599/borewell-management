// The numbers of the Adjust popup (adjust.js) and its reasons. Pure functions, no screen.
export const r1 = (n) => Math.round(n * 10) / 10;

/** Why the count is not right, per thing. The words are kept in the entry. */
export const WHY = Object.freeze({
    diesel: ['Leak or spill', 'Taken out', 'Fill not entered', 'Not sure'],
    pipes: ['Cut or damaged', 'Given to someone', 'Returned to the shop', 'Lost', 'Found more', 'Not sure'],
    item: ['Damaged', 'Given to someone', 'Lost', 'Found more', 'Not sure'],
    feet: ['Used before the app', 'Used on another rig', 'Not sure'],
    cash: ['Expense not entered', 'Bill payment not entered', 'Short', 'Extra', 'Not sure']
});

/** "Cut or damaged: two pipes bent": the words kept in the note, so older app versions show them too. */
export const whyNote = (why, note = '') => [why, String(note || '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(': ').slice(0, 200);

/**
 * What the popup shows for a typed number.
 *   was = what the app says (null = not known yet), typed = the text of the box
 *   pack = { of: 20 }: kept in feet, typed in pipes. A piece that is not a whole pipe stays as it is
 *   (250 ft = 12 pipes + 10 ft; 11 pipes typed = 230 ft), feet are typed in feet.
 * → { kind: 'empty' | 'first' | 'same' | 'change', was, real, diff }
 */
export function adjustState({ was = null, typed = '', pack = null, max = Infinity, whole = false } = {}) {
    const known = was !== null && was !== undefined && Number.isFinite(Number(was));
    const w = known ? r1(Number(was)) : null;
    const text = String(typed ?? '').replace(/,/g, '').trim();
    const n = Number(text);
    if (!text || !Number.isFinite(n)) return { kind: 'empty', was: w, real: null, diff: 0 };
    let v = Math.min(max, Math.max(0, whole ? Math.floor(n) : r1(n)));
    if (pack) {
        v = Math.floor(v);
        const rest = known && w > 0 ? r1(w - Math.floor(w / pack.of) * pack.of) : 0;
        v = r1(v * pack.of + rest);
    }
    if (!known) return { kind: 'first', was: null, real: v, diff: 0 };
    const diff = r1(v - w);
    return { kind: diff ? 'change' : 'same', was: w, real: v, diff };
}
