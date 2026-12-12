// Stock hub maths (3 Stock, Dec 2026): diesel of a month per rig (from Cash → Diesel, option A:
// only what is bought), feet drilled on final bills, shops and last price of earlier pipe purchases.
import { billDay } from './stockMath.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Feet drilled on final bills of a month (YYYY-MM) for a rig (null = all). */
export function feetDrilled(bills, { month, rigId = null, rigOf = (x) => x?.rigId || null } = {}) {
    let ft = 0;
    for (const b of Array.isArray(bills) ? bills : []) {
        if (!b || b.deleted || (b.snapshot?.docType || 'QUOTATION') !== 'INVOICE') continue;
        if (rigId && rigOf(b) !== rigId) continue;
        if (!billDay(b).startsWith(month)) continue;
        ft += Math.max(0, num(b.snapshot?.totalDepth));
    }
    return ft;
}

/** Diesel bought in a month: { litres, amount, rate, perFt } (perFt null when no feet drilled). */
export function dieselMonth(cash, bills, { month, rigId = null, rigOf } = {}) {
    let litres = 0;
    let amount = 0;
    let priced = 0;
    for (const e of Array.isArray(cash) ? cash : []) {
        if (!e || e.deleted || e.type !== 'diesel' || !String(e.date || '').startsWith(month)) continue;
        if (rigId && e.rigId !== rigId) continue;
        litres += num(e.litres);
        amount += num(e.amount);
        if (num(e.amount) > 0) priced += num(e.litres);
    }
    const ft = feetDrilled(bills, { month, rigId, rigOf });
    const r2 = (n) => Math.round(n * 100) / 100;
    return {
        litres: r2(litres),
        amount: Math.round(amount),
        rate: priced ? r2(amount / priced) : null,
        feet: ft,
        perFt: ft > 0 && litres > 0 ? Math.round((litres / ft) * 100) / 100 : null
    };
}

/** Shop names from earlier purchases (the note), most used first. */
export function shopNames(entries, limit = 4) {
    const n = new Map();
    for (const e of entries || []) {
        const s = String(e?.note || '').trim();
        if (!s || e.type !== 'purchase') continue;
        n.set(s, (n.get(s) || 0) + 1);
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s).slice(0, limit);
}

/** Cost per pipe paid last time for a size ('casing1' | 'casing2'), or 0. */
export function lastPipeCost(entries, key) {
    const cost = key === 'casing1' ? 'cost1' : 'cost2';
    const list = (entries || []).filter((e) => e?.type === 'purchase' && num(e[cost]) > 0)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list.length ? num(list[0][cost]) : 0;
}
