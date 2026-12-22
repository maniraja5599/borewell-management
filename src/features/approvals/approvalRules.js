// "Ask the owner" (owner, 22 Dec 2026): what staff may ask for, and which switches the owner has.
// The switches live in the company settings (brand.approvals = { key: true | false }), so every phone
// gets them. The server keeps the same defaults (drillrig.ask_rule, SQL 0038). Pure: no DOM, no storage.

// can: staff could not do it at all; on = they may ask. must: staff can do it; on = they ask first.
export const ASK_RULES = [
    { key: 'skip_work', group: 'can', on: true, art: 'clipboard-list', title: 'Skip work details', text: 'They ask when a bore has no work details yet.' },
    { key: 'pay_change', group: 'can', on: true, art: 'wallet', title: 'Change or remove a payment', text: 'They ask to fix a wrong payment.' },
    { key: 'bill_delete', group: 'can', on: true, art: 'trash-2', title: 'Delete a bill', text: 'You tap Allow, then the bill is deleted.' },
    { key: 'discount', group: 'must', on: false, art: 'calculator', title: 'Give a discount', text: 'A discount waits for your OK.' },
    { key: 'bill_change', group: 'must', on: false, art: 'file-text', title: "Change a saved bill's total", text: 'A new total waits for your OK.' }
];
export const ruleKey = (kind) => (kind === 'pay_edit' || kind === 'pay_remove' ? 'pay_change' : kind);

export function askRuleOn(brand, kind) {
    const key = ruleKey(kind);
    const v = brand?.approvals?.[key];
    if (typeof v === 'boolean') return v;
    return ASK_RULES.find((r) => r.key === key)?.on === true;
}

const num = (v) => Math.round(Number(v) || 0);
/** The bill's total before discounts given with payments (those follow the payments, not the bill). */
const baseTotal = (s) => (Number.isFinite(Number(s?.totalBeforePaymentDiscount)) && s?.totalBeforePaymentDiscount !== null ? num(s.totalBeforePaymentDiscount) : num(s?.grandTotal) + num(s?.paymentDiscount));

/**
 * What must staff ask before this bill is saved? null = nothing.
 * old: the saved bill when one is being changed; res: the bill as it is now; cust: customer name.
 */
export function billSaveQuestion(brand, { old = null, res, cust = '' }) {
    if (!res) return null;
    const disc = num(res.discountAmount);
    if (old && (old.snapshot?.docType || 'QUOTATION') === 'INVOICE' && askRuleOn(brand, 'bill_change') && baseTotal(res) !== baseTotal(old.snapshot)) {
        return { kind: 'bill_change', bill: String(old.id), ref: '', info: { billNo: old.billNo, cust, total: num(old.snapshot?.grandTotal), toTotal: num(res.grandTotal), discount: disc || undefined } };
    }
    if (askRuleOn(brand, 'discount') && disc > num(old?.snapshot?.discountAmount)) {
        return { kind: 'discount', bill: old ? String(old.id) : 'new', ref: '', info: { billNo: old?.billNo, cust, total: num(res.grandTotal), discount: disc } };
    }
    return null;
}

/** Does an earlier OK cover this question? A grant: { kind, bill, ref, cust, amount, at }. Good for 7 days. */
export function grantCovers(g, q, now = Date.now()) {
    if (!g || g.kind !== q.kind || g.bill !== q.bill || now - (g.at || 0) > 7 * 86400000) return false;
    if (q.kind === 'bill_change') return num(g.amount) === num(q.info.toTotal) && num(q.info.discount) <= num(g.discount);
    if (q.kind === 'discount') return num(q.info.discount) <= num(g.amount) && (q.bill !== 'new' || String(g.cust || '').trim().toLowerCase() === String(q.info.cust || '').trim().toLowerCase()) && (g.ref === 'pay') === (q.ref === 'pay');
    return false;
}
export const grantOf = (row, now = Date.now()) => ({ id: row.id, kind: row.kind, bill: row.bill, ref: row.ref === 'pay' ? 'pay' : '', cust: row.info?.cust || '', amount: row.kind === 'bill_change' ? row.info?.toTotal : row.info?.discount, discount: row.info?.discount || 0, at: now });
