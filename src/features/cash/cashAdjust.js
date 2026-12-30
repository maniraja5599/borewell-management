// Cash in hand put right (owner, 29 Dec 2026): the owner counts the cash with a person and types what is there.
// It is one line in the cash book, never an expense. It is kept as a "cash received" or a received hand-over with
// fix = { was, now, why }, so an older app version and the server count the same cash; the words come from fix.
import { openAdjust } from '../../ui/adjust.js';
import { WHY } from '../../ui/adjustMath.js';
import { todayYmd } from '../workers/workersMath.js';
import { cashBook, inr, makeEntry, markReceived } from './cashMath.js';
import { billsAndAdvances } from '../bookings/bookingStore.js';
import { cashChanged, me, readCash, saveCash } from './expenseStore.js';

/** The entry for a counted cash: { entry } or { error }. holder = { id, name } whose cash it is, who = the owner. */
export function fixEntry({ was, real, why, note = '', rigId = null }, holder, who, now = new Date()) {
    const diff = Math.round(real - was);
    if (!diff) return { error: 'The cash is the same: nothing to change.' };
    const res = makeEntry({ type: diff > 0 ? 'in' : 'handover', from: 'owner', to: 'owner', amount: Math.abs(diff), date: todayYmd(now), note, rigId }, { me: holder, now });
    if (res.error) return res;
    const entry = { ...res.entry, fix: { was: Math.round(was), now: Math.round(real), why }, by: { id: who?.id || '', name: who?.name || '' } };
    return { entry: diff < 0 ? markReceived(entry, who, now) : entry };
}

/** person = { id, name }; rigId: the rig its line belongs to (a manager sees the lines of their own rigs). Owner only. */
export function adjustCash(app, person, { rigId = null, onClose } = {}) {
    const mine = person.id === me().id;
    const balance = () => cashBook(readCash(), billsAndAdvances(app), person.id).balance;
    return openAdjust({
        id: 'adjCash', title: mine ? 'Adjust my cash' : `Adjust cash with ${person.name}`, sub: 'Cash in hand', ic: 'wallet', money: true, onClose,
        read: balance, text: inr, unit: '', max: 10000000, step: 100,
        ask: 'How much cash is in hand now?', look: mine ? 'Count the cash.' : 'Count it together.',
        note: 'It is one line in the day book, never an expense. Only the owner can do this.', why: WHY.cash,
        save: (real, s) => {
            const res = fixEntry({ was: s.was, real, why: s.why, note: s.note, rigId }, person, me());
            if (res.error) return res;
            if (!saveCash(app, [res.entry, ...readCash()])) return { error: 'Could not save. Try again.' };
            cashChanged();
            return { undo: () => { const ok = saveCash(app, readCash().filter((e) => e.id !== res.entry.id)); cashChanged(); return ok; } };
        }
    });
}
