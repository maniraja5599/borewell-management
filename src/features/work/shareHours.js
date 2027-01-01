// Several bores, one reading (owner's pick A, 1 Jan 2027): the hour meter was read only after the last of them, so its hours
// are shared by their feet. Before this the last bore got all the hours ("36 hours, may have lost"). Pure: no DOM.
import { newFeet } from '../../core/bores.js';

const dayOf = (b) => String(b?.billDate || b?.createdAt || '').slice(0, 10);
const keyOf = (b) => `${dayOf(b)} ${b?.createdAt || ''}`;
const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
export const SHARE_MOST = 10; // more than that is a guess, not a share

/**
 * The bores of the same rig between the last reading and this bill which have no reading, oldest first. [] when there are none,
 * when nothing was read before, or when there are too many. counts(b) = takes work details; own(b) = our own rig drilled it.
 */
export function waitingBefore(bills, bill, { rigOf = (b) => b.rigId || null, counts = () => true } = {}) {
    const mine = keyOf(bill); const rig = rigOf(bill);
    const before = (bills || []).filter((b) => b && !b.deleted && b.id !== bill?.id && counts(b) && rigOf(b) === rig && keyOf(b) < mine);
    const read = before.filter((b) => has(b.work?.compEnd)).reduce((m, b) => (keyOf(b) > m ? keyOf(b) : m), '');
    if (!read) return [];
    const list = before.filter((b) => keyOf(b) > read).sort((a, b) => keyOf(a).localeCompare(keyOf(b)));
    return list.length < SHARE_MOST ? list : [];
}

/** Hours shared by the feet drilled: [{ bill, start, end, hours, ft, perHr }], one after the other; the last one ends at `end`. */
export function shareHours(bills, start, end) {
    const a = Number(start); const z = Number(end);
    const feet = bills.map((b) => Math.max(0, newFeet(b.snapshot)));
    const all = feet.reduce((n, f) => n + f, 0);
    if (!has(start) || !has(end) || z < a || !(all > 0)) return [];
    let done = 0; let from = a;
    return bills.map((bill, i) => {
        done += feet[i];
        const to = i === bills.length - 1 ? z : Math.round((a + ((z - a) * done) / all) * 10) / 10;
        const hours = Math.round((to - from) * 10) / 10;
        const row = { bill, start: from, end: to, hours, ft: feet[i], perHr: hours > 0 && feet[i] > 0 ? Math.round((z - a) > 0 ? all / (z - a) : 0) : 0 };
        from = to;
        return row;
    });
}
