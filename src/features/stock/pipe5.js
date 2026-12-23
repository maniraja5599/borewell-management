// 5" casing pipe of 4.75" bores in Stock (owner, 23 Dec 2026). Maths only.
// Kept as an "other item" named like the bill's own 5" line (PVC5_NAME, in feet), so final bills take it
// out, counts made in Other items before this carry over, and older app versions still read it right.
// Here it is shown and typed in pipes. A purchase also keeps { pipes, pipeFt, costPipe }.
import { PVC5_NAME, SMALL_DIA, ownsFiveInch } from '../../core/boreSize.js';
import { itemKey, isItemEntry, itemStock, makeItemEntry } from './otherStockMath.js';
import { PIPE_FT } from './stockMath.js';

export const KEY5 = itemKey(PVC5_NAME);
export const NAME5 = '5"';
export const LOW5_FT = 100; // like the 7" pipe, till the owner sets a level
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = (n) => Math.round(n * 10) / 10;

export const isFive = (e) => isItemEntry(e) && itemKey(e.key || e.name) === KEY5;

/** Does this company see a 5" row? Only with 4.75" bores, and not when one of its two own pipes is 5" already. */
export function usesFive({ names = [], profiles = [], entries = [], bills = [] } = {}) {
    if (ownsFiveInch(names[0], names[1])) return false;
    return (profiles || []).some((p) => p?.dia === SMALL_DIA) || (entries || []).some(isFive) || (bills || []).some((b) => !b?.deleted && num(b?.snapshot?.pvc5Length) > 0);
}
export const showsFive = (app, entries) => usesFive({ names: [app?.getCasing1Name?.(), app?.getCasing2Name?.()], profiles: app?.rateProfiles, entries, bills: app?.history });

/** Same shape as one size of stockSummary, plus its own start: { tracking, since, in, used, balance, entries }. */
export function fiveStock({ entries = [], bills = [], rigId = null, rigOf } = {}) {
    const [it] = itemStock({ entries: (entries || []).filter(isFive), bills, rigId, ...(rigOf ? { rigOf } : {}) });
    return it ? { tracking: true, since: it.since, in: it.in, used: it.used, balance: it.balance, entries: it.entries } : { tracking: false, since: null, in: 0, used: 0, balance: 0, entries: [] };
}

/** The warn level in feet: what the owner saved (0 = no warning), else 100 ft. lows = brand.stockItemLow. */
export const lowFive = (lows) => (lows && lows[KEY5] !== undefined && num(lows[KEY5]) >= 0 ? num(lows[KEY5]) : LOW5_FT);
/** { key: 'pvc5', … } like stockMath.lowStock, or null. */
export function fiveIsLow(s, limit) {
    if (!s?.tracking || (!s.in && !s.used)) return null;
    return s.balance < 0 || (limit > 0 && s.balance <= limit) ? { key: 'pvc5', balance: s.balance, limit, negative: s.balance < 0 } : null;
}

/** ₹ per pipe the last time it was bought (entries typed in feet before: ₹ per ft × pipe length). 0 = never. */
export function lastFiveCost(entries, pipeFt = PIPE_FT) {
    const list = (entries || []).filter((e) => isFive(e) && e.kind === 'purchase' && (num(e.costPipe) > 0 || num(e.cost) > 0))
        .sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list.length ? Math.round(num(list[0].costPipe) || num(list[0].cost) * pipeFt) : 0;
}

/** Pipes of an entry: as typed, else feet ÷ pipe length. */
export const pipesOf = (e, pipeFt = PIPE_FT) => (e?.pipes !== undefined ? num(e.pipes) : r1(num(e?.qty) / (num(e?.pipeFt) || pipeFt)));

/**
 * A 5" entry typed in pipes (opening, purchase) or in feet (adjust: `ft`). A purchase needs its price, like
 * the other pipes. more: dealer, payLater, buyId, billNo, note.
 */
export function makeFiveEntry({ kind, pipes, ft, costPipe, pipeFt = PIPE_FT, day, rigId, ...more }, now = new Date()) {
    const c = Math.round(num(costPipe));
    if (kind !== 'adjust' && (pipes === '' || pipes === undefined || !Number.isFinite(Number(pipes)))) return { error: 'Enter how many pipes.' };
    if (kind !== 'adjust' && num(pipes) > 5000) return { error: 'That is more than 5,000 pipes. Please check.' };
    const res = makeItemEntry({ ...more, kind, name: PVC5_NAME, unit: 'ft', qty: kind === 'adjust' ? ft : num(pipes) * pipeFt, day, rigId }, now);
    if (res.error) return res;
    if (kind === 'purchase' && !(c > 0)) return { error: 'Enter the cost per pipe.' };
    if (kind !== 'adjust') Object.assign(res.entry, { pipes: num(pipes), pipeFt });
    if (kind === 'purchase') Object.assign(res.entry, { costPipe: c, cost: Math.round((c / pipeFt) * 100) / 100, amount: Math.round(c * num(pipes)) });
    return res;
}
