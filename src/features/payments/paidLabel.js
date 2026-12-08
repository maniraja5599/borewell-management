// What the bill calls the money already received (owner, 8 Dec 2026): "Advance Paid" while the only
// money is the advance taken with the bill; once a payment came after the bill, it is all "Paid".
// Works on old bills too: it only compares two figures every saved bill already has.
export function paidLabel(snap) {
    const paid = Math.round(Number(snap?.advancePaidAmount) || 0);
    const adv = Math.round(Number(snap?.initialAdvanceAmount ?? snap?.advancePaidAmount) || 0);
    return adv > 0 && paid === adv ? 'Advance Paid' : 'Paid';
}
