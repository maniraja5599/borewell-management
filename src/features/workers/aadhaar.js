// The 12 digits of an Aadhaar card: is it right, and how it is shown. Pure (no cloud); the number itself is kept by idLock.js.
export const digits = (v) => String(v || '').replace(/\D/g, '');

/** "1234 5678 9012" */
export const spaced = (v) => digits(v).replace(/(\d{4})(?=\d)/g, '$1 ');

// The 12th digit is worked out from the other 11 (Verhoeff): one wrong or two swapped digits are found at once.
const D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]];
const P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];
export function goodAadhaar(v) {
    const d = digits(v);
    return /^[2-9]\d{11}$/.test(d) && [...d].reverse().reduce((c, x, i) => D[c][P[i % 8][Number(x)]], 0) === 0;
}
/** '' = fine or empty, else what to tell the person. */
export function aadhaarProblem(v) {
    const d = digits(v);
    if (!d) return String(v || '').trim() ? 'Aadhaar number has 12 digits.' : '';
    if (d.length !== 12) return 'Aadhaar number has 12 digits.';
    return goodAadhaar(d) ? '' : 'This Aadhaar number is not right. Check the 12 digits with the card.';
}

/** The last 4 digits this phone knows ('' = none kept). A number typed in an older version shows its last 4 too. */
export const lastFour = (w) => (/^\d{4}$/.test(w?.aadhaarLast4 || '') ? w.aadhaarLast4 : digits(w?.aadhaar).length === 12 ? digits(w.aadhaar).slice(-4) : '');
export const masked = (w) => { const l = lastFour(w); return l ? `XXXX XXXX ${l}` : ''; };
/** A staff record as it may leave this phone (backup file): never with a full number. */
export function withoutId(w) {
    if (!w || w.aadhaar === undefined) return w;
    const last = lastFour(w);
    const { aadhaar, ...rest } = w;
    return last ? { ...rest, aadhaarLast4: last } : rest;
}
