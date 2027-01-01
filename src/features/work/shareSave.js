// "Save all 3 bores" (owner's pick A, 1 Jan 2027): one reading after several bores. Each bore gets its own hours by its feet,
// the operator whose turn it was, and the bit and hammer in use. A bore that has work details without a reading keeps them:
// only its hours are filled in.
import { STORAGE_KEYS } from '../../data/storage.js';
import { cleanWork } from './workMath.js';
import { shareHours } from './shareHours.js';
import { workStart } from './workStart.js';

/** What each bore is saved with: [{ bill, start, end, hours, ft, perHr, work }], oldest first. bills = oldest first, the last one is this bore. */
export function sharePlan(app, bills, start, end) {
    let history = app.history || [];
    return shareHours(bills, start, end).map((r) => {
        const read = { compStart: r.start, compEnd: r.end, shared: true };
        let work = r.bill.work;
        if (!work) {
            const st = workStart(app, r.bill, { history });
            const bit = st.bitNow();
            work = { operatorId: st.turn(), hammerId: st.keepActive(st.lastHammer, 'hammer') || st.firstOf('hammer'), obHammerId: st.cased() ? st.obNow() : '', bits: bit ? [{ toolId: bit, mm: st.mmOf(bit) }] : [] };
        }
        work = cleanWork({ ...work, ...read });
        history = history.map((b) => (b.id === r.bill.id ? { ...b, work } : b)); // the next one takes its turn after this
        return { ...r, work };
    });
}

/** Writes them all in one save. Returns the saved bills, oldest first. */
export function saveShared(app, plan) {
    const at = new Date().toISOString();
    const byId = new Map(plan.map((r) => [r.bill.id, r.work]));
    const saved = [];
    app.history.forEach((b, i) => {
        if (!byId.has(b.id)) return;
        app.history[i] = { ...b, work: byId.get(b.id), updatedAt: at };
        saved.push(app.history[i]);
    });
    app.saveToStorage(STORAGE_KEYS.history, app.history, []);
    return plan.map((r) => saved.find((b) => b.id === r.bill.id)).filter(Boolean);
}
