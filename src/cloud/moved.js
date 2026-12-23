// Something or someone that moved between rigs (owner, 23 Dec 2026: "10 or more rigs must work right everywhere").
//   rigLog = [{ rigId, until }]  where it was before, oldest first (rigId null = office), and its last day there
//   away   = { <rig id | 'office'>: totals }  what was done on the rigs before, for the phones that cannot see
//            them: a manager's phone has only the bills, attendance and money of their own rigs.
//            staff { bal, day } (workers/attendanceMath.js) · bits, hammers { ft, bores, since, mm, day }
//            (features/units/movedSync.js). A phone that has those rows writes it; it is read only where they are missing.
// Pure functions.
import { seesRig } from './access.js';

export const rigKey = (id) => id || 'office';
const idOf = (key) => (key === 'office' ? null : key);

/** The totals of the rigs this phone cannot see: [{ rig, ...totals }]. */
export function unseen(rec, sees = seesRig) {
    const a = rec?.away;
    if (!a || typeof a !== 'object') return [];
    return Object.entries(a).filter(([k, v]) => v && typeof v === 'object' && !sees(idOf(k))).map(([rig, v]) => ({ ...v, rig }));
}

/**
 * `away` written again: the rigs this phone sees get `totals` (Map or entries: rig key → totals), the others
 * keep what they had, the rig it is on now has none. Returns the record itself when nothing changed.
 */
export function withAway(rec, totals, sees = seesRig) {
    const here = rigKey(rec.rigId);
    const next = {};
    for (const { rig, ...v } of unseen(rec, sees)) if (rig !== here) next[rig] = v;
    for (const [k, v] of totals) if (k !== here && v) next[k] = v;
    const sig = (o) => JSON.stringify(Object.keys(o || {}).sort().map((k) => [k, Object.entries(o[k] || {}).sort(([p], [q]) => (p < q ? -1 : 1))]));
    if (sig(next) === sig(rec.away)) return rec;
    const { away, ...rest } = rec;
    return Object.keys(next).length ? { ...rest, away: next } : rest;
}

/** The last day it was on that rig before (a rig key), or ''. */
export const leftOn = (rec, key) => (rec?.rigLog || []).filter((m) => rigKey(m.rigId) === key).map((m) => String(m.until || '')).sort().pop() || '';
/** The day it came to the rig it is on now, or '' when it never moved. */
export const cameOn = (rec) => String((rec?.rigLog || []).at(-1)?.until || '');

/** Was a bit, a hammer or a vehicle on this rig on that day? The day it moved counts for both rigs. */
export function wasOnRig(rec, rigId, day) {
    let from = '';
    for (const m of rec?.rigLog || []) {
        if (m.rigId === rigId && day >= from && day <= m.until) return true;
        from = m.until;
    }
    return rec?.rigId === rigId && day >= from;
}

/**
 * The log after it goes to rig `to`; until = its last day on the rig it leaves.
 * Moved again before another day passed = a wrong tap put right: the rig in between never had it.
 */
export function logMove(rec, to, until) {
    let log = [...(rec?.rigLog || [])];
    const last = log.at(-1);
    if (last && last.until >= until) { if (rigKey(last.rigId) === rigKey(to)) log = log.slice(0, -1); } else log.push({ rigId: rec?.rigId || null, until });
    return log.length > 20 ? [log[0], ...log.slice(-19)] : log; // the first stays: the rig it was bought for
}
