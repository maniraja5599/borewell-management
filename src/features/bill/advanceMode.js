// How the bill's advance came in (New Bill "Advance received" box: Cash / UPI / Bank, owner 21 Dec 2026).
// Cash stays mode 'Advance' (counts in the taker's cash in hand, as before). UPI / Bank save the
// advance with that payment mode, the same as switching it later with ✏️ in Payments.
// Old bills have no choice saved: they read as cash, so nothing about them changes.

/** Payment fields for a new / changed advance. */
export function advanceModeFields(paidBy) {
    if (paidBy === 'upi') return { mode: 'UPI' };
    if (paidBy === 'bank') return { mode: 'Bank' };
    return { mode: 'Advance' };
}

/** 'cash' | 'upi' | 'bank' for a saved bill's single advance (any other mode reads as 'cash'). */
export function advancePaidByOf(item) {
    const pays = Array.isArray(item?.payments) ? item.payments : [];
    const adv = pays.length === 1 && pays[0]?.isAdvance ? pays[0] : null;
    if (adv?.mode === 'UPI') return 'upi';
    if (adv?.mode === 'Bank') return 'bank';
    return 'cash';
}
