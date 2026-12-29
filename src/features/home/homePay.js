// Home: "To pay" and "who has the cash" (owner, 28 Dec 2026, canvas "Home page", A Money first). Pure: lists in, figures out.
import { addMonths } from '../money/moneyMath.js';
import { assetOf } from '../units/assetMath.js';
import { isCashPayment } from '../cash/cashMath.js';
import { daysSince } from './homeMath.js';

/** Loan EMIs not marked paid, up to this month: [{ rigId, amount, months, bank }]. */
export function emiToPay(assets, rigIds, today) {
    const month = String(today).slice(0, 7);
    const out = [];
    for (const rigId of rigIds) {
        const loan = assetOf(assets, rigId)?.loan;
        if (!loan?.on || loan.closedOn || !/^\d{4}-\d{2}$/.test(loan.startMonth || '')) continue;
        const paid = new Set((loan.paid || []).map((p) => p.month));
        let months = 0;
        for (let m = loan.startMonth, i = 0; m <= month && i < 600; m = addMonths(m, 1), i++) if (!paid.has(m)) months += 1;
        const amount = months * (Math.round(Number(loan.amount)) || 0);
        if (amount > 0) out.push({ rigId, amount, months, bank: loan.bank || '' });
    }
    return out;
}

/** For every cash holder: the rig of their last line and the last day they gave cash back. Map id → { rigId, gave }. */
export function holderFacts(entries, bills) {
    const by = new Map();
    const see = (id, day, rigId, gave) => {
        if (!id) return;
        const x = by.get(id) || { rigId: null, at: '', gave: '' };
        if (rigId && day >= x.at) { x.rigId = rigId; x.at = day; }
        if (gave && day > x.gave) x.gave = day;
        by.set(id, x);
    };
    for (const e of entries || []) if (e && !e.deleted && e.type !== 'move') see(e.holderId, String(e.date || '').slice(0, 10), e.rigId, e.type === 'handover' && !e.fix);
    for (const b of bills || []) if (b?.rigId && b.rigId !== 'none') for (const p of Array.isArray(b.payments) ? b.payments : []) if (p && isCashPayment(p)) see(p.by?.id, String(p.date || '').slice(0, 10), b.rigId, false);
    return by;
}

/** "gave back today" / "gave back 3 days ago"; '' when never. */
export function gaveText(day, today) {
    if (!day) return '';
    const n = daysSince(day, today);
    return `gave back ${n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`}`;
}
