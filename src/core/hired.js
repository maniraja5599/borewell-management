// A bill drilled by a rig we hired (owner, 23 Dec 2026: agents hire a rig and bill the party).
// bill.hire = { id, name, rates, pipe: { casing1, casing2, pvc5: 'mine' | 'rig' }, extra, note, cost, pipeCost, … }
// (features/hire/hireMath.js). It sits beside the bill's snapshot, never in it: the party's paper cannot show it.
// Our own diesel, bits, hammers, staff and work log have nothing to do with such a bill.

export const isHired = (bill) => Boolean(bill?.hire?.id);
/** Does this bill take pipe of this size from our own stock? The rig's pipe does not. */
export const ourPipe = (bill, key) => !isHired(bill) || bill.hire.pipe?.[key] !== 'rig';
