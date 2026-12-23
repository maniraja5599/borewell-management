// Stock hub maths (3 Stock, Dec 2026): diesel of a month per rig (from Cash → Diesel, option A:
// only what is bought), feet drilled on final bills, shops and last price of earlier pipe purchases.
import { newFeet } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { dieselCost } from '../dealers/dealerMath.js';
import { billDay, stockSummary, pipesUsed, PIPE_FT } from './stockMath.js';
import { billQty } from './otherStockMath.js';
import { KEY5, isFive, fiveStock, pipesOf } from './pipe5.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Feet our own rigs drilled on final bills of a month (YYYY-MM) for a rig (null = all). */
export function feetDrilled(bills, { month, rigId = null, rigOf = (x) => x?.rigId || null } = {}) {
    let ft = 0;
    for (const b of Array.isArray(bills) ? bills : []) {
        if (!b || b.deleted || (b.snapshot?.docType || 'QUOTATION') !== 'INVOICE') continue;
        if (isHired(b) || (rigId && rigOf(b) !== rigId)) continue; // a hired rig burns its own diesel
        if (!billDay(b).startsWith(month)) continue;
        ft += newFeet(b.snapshot);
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
        amount += dieselCost(e);
        if (dieselCost(e) > 0) priced += num(e.litres);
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

/**
 * Diesel of a month, rig by rig, most litres first (owner, 23 Dec 2026): [{ id, litres, amount, feet, perFt }].
 * id null = Office (no rig). Only rigs with diesel or feet; the rows add up to dieselMonth of all rigs.
 */
export function dieselByRig(cash, bills, { month, rigIds = [], rigOf } = {}) {
    const known = new Set(rigIds);
    const by = new Map(rigIds.map((id) => [id, []]));
    by.set(null, []);
    for (const e of Array.isArray(cash) ? cash : []) if (e && e.type === 'diesel') by.get(known.has(e.rigId) ? e.rigId : null).push(e);
    return [...by].map(([id, list]) => {
        if (id) return { id, ...dieselMonth(list, bills, { month, rigId: id, rigOf }) };
        return { id: null, ...dieselMonth(list, [], { month }) };
    }).filter((x) => x.litres > 0 || x.feet > 0).sort((a, b) => b.litres - a.litres || b.feet - a.feet);
}

/** Fills of one month put together by vehicle, most litres first: [{ vehicleId, litres, amount }] ('' = not marked). */
export function dieselByVehicle(fills, vehicleIds = []) {
    const known = new Set(vehicleIds);
    const by = new Map();
    for (const e of fills || []) {
        const k = known.has(e.vehicleId) ? e.vehicleId : '';
        const x = by.get(k) || { vehicleId: k, litres: 0, amount: 0 };
        x.litres += num(e.litres);
        x.amount += dieselCost(e);
        by.set(k, x);
    }
    return [...by.values()].map((x) => ({ ...x, litres: Math.round(x.litres * 100) / 100, amount: Math.round(x.amount) })).sort((a, b) => b.litres - a.litres);
}

/** Cost per pipe paid last time for a size ('casing1' | 'casing2'), or 0. */
export function lastPipeCost(entries, key) {
    const cost = key === 'casing1' ? 'cost1' : 'cost2';
    const list = (entries || []).filter((e) => e?.type === 'purchase' && num(e[cost]) > 0)
        .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list.length ? num(list[0][cost]) : 0;
}

/**
 * Pipe report of one month (owner, 18 Dec 2026): pipes bought (count, ₹), pipes used on final
 * bills (feet ÷ pipe length) and on how many bores, pipes per bore, and pipes left now — per size.
 * { bought: { pipes, amount }, used: { pipes, bores }, perBore, left: { pipes }, size: { casing1, casing2 } }
 * five: true → also size.pvc5, the 5" pipe of 4.75" bores (kept as an item, pipe5.js), and it counts in the totals.
 */
export function pipeReport({ entries = [], bills = [], month, rigId = null, rigOf = (x) => x?.rigId || null, pipeFt = PIPE_FT, five = false } = {}) {
    const onRig = (x) => !rigId || rigOf(x) === rigId;
    const r1 = (n) => Math.round(n * 10) / 10;
    const size = {
        ...(five ? { pvc5: { bought: 0, amount: 0, usedFt: 0, used: 0, moved: 0, left: 0 } } : {}),
        casing1: { bought: 0, amount: 0, usedFt: 0, used: 0, moved: 0, left: 0 },
        casing2: { bought: 0, amount: 0, usedFt: 0, used: 0, moved: 0, left: 0 }
    };
    for (const e of five ? entries || [] : []) {
        if (!isFive(e) || !onRig(e) || !String(e.day || '').startsWith(month)) continue;
        if (e.kind === 'move') size.pvc5.moved += pipesOf(e, pipeFt);
        if (e.kind === 'purchase') { size.pvc5.bought += pipesOf(e, pipeFt); size.pvc5.amount += num(e.amount); }
    }
    for (const e of Array.isArray(entries) ? entries : []) {
        if (!e || !onRig(e) || !String(e.date || '').startsWith(month)) continue;
        if (e.type === 'move') { size.casing1.moved += num(e.casing1Pipes); size.casing2.moved += num(e.casing2Pipes); }
        if (e.type !== 'purchase') continue;
        const ft = (k) => num(e[`${k}Ft`]);
        for (const [k, pk, ck] of [['casing1', 'casing1Pipes', 'cost1'], ['casing2', 'casing2Pipes', 'cost2']]) {
            const pipes = e[pk] !== undefined ? num(e[pk]) : ft(k) / (num(e.pipeFt) || pipeFt);
            size[k].bought += pipes;
            size[k].amount += pipes * num(e[ck]);
        }
    }
    let bores = 0;
    for (const b of Array.isArray(bills) ? bills : []) {
        if (!b || b.deleted || (b.snapshot?.docType || 'QUOTATION') !== 'INVOICE' || !onRig(b)) continue;
        if (!billDay(b).startsWith(month)) continue;
        const { p1: f1, p2: f2 } = pipesUsed(b);
        const f5 = five ? billQty(b, KEY5) : 0;
        if (f5) size.pvc5.usedFt += f5;
        if (f1 || f2 || f5) bores++;
        size.casing1.usedFt += f1;
        size.casing2.usedFt += f2;
    }
    const s = stockSummary({ entries, bills, rigId, rigOf });
    const s5 = five ? fiveStock({ entries, bills, rigId, rigOf }) : null;
    const keys = Object.keys(size);
    const sum = (what) => keys.reduce((t, k) => t + (size[k][what] || 0), 0);
    for (const k of keys) {
        const mine = k === 'pvc5' ? s5 : s;
        size[k].bought = r1(size[k].bought);
        size[k].amount = Math.round(size[k].amount);
        size[k].used = r1(size[k].usedFt / pipeFt);
        size[k].left = mine.tracking ? Math.floor(Math.max(0, k === 'pvc5' ? s5.balance : s[k].balance) / pipeFt) : null;
    }
    const used = r1(sum('used'));
    const tracking = s.tracking || Boolean(s5?.tracking);
    return {
        month,
        tracking,
        bought: { pipes: r1(sum('bought')), amount: sum('amount') },
        used: { pipes: used, bores },
        perBore: bores ? r1(used / bores) : null,
        left: { pipes: tracking ? sum('left') : null },
        size
    };
}

/** The last n months, newest first: ['2026-12', '2026-11', …]. */
export function lastMonths(today, n = 4) {
    const [y, m] = String(today).slice(0, 7).split('-').map(Number);
    const out = [];
    for (let i = 0; i < n; i++) {
        const d = new Date(Date.UTC(y, m - 1 - i, 1));
        out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    return out;
}
