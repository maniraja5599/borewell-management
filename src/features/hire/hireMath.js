// Hired rigs (owner, 23 Dec 2026, canvas "DrillRig for agents"): the party pays one price, we pay the rig another.
// Pure: what a bore costs us, our own pipes on it, the profit, and each rig's account.
//   rig record (kept in the dealers list, hire: true): { id, hire, name, owner, phone, place, rates, opening?, hidden? }
//   rates: { kind: 'flat' | 'slab', perFt, slabs: [{ span, rate }], bata, casing1, casing2, pvc5 }  (₹ per ft, bata ₹ per bore)
import { hashString } from '../../cloud/syncPlan.js';
import { cleanMobile, mobileHelp } from '../../core/phone.js';
import { boreCount, savedBores } from '../../core/bores.js';
import { isHired } from '../../core/hired.js';
import { billDay, dueOf, isInvoice, totalOf } from '../report/reportMath.js';
import { groupOf, monthOf } from '../money/moneyMath.js';

export const HIRE_CAT = { key: 'rig_hire', label: 'Rig hire' };
export const RIG_MODE = 'Paid to rig';
export const PIPES = [['casing1', 'pvc7Length'], ['casing2', 'pvc10Length'], ['pvc5', 'pvc5Length']];
export const MAX_SLABS = 12;

const num = (v) => { const n = Number(String(v ?? '').replace(/[,₹\s]/g, '')); return Number.isFinite(n) ? Math.max(0, n) : 0; };
const clean = (v, max = 60) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const nameKey = (v) => clean(v).toLowerCase();
const live = (b) => b && !b.deleted && !b.isSample && !b.sample;

/* ------------------------------------------------------------------ the rig and its rates */

export function cleanRates(r) {
    const slabs = (Array.isArray(r?.slabs) ? r.slabs : []).map((s) => ({ span: Math.round(num(s?.span)), rate: num(s?.rate) })).filter((s) => s.rate > 0).slice(0, MAX_SLABS);
    return {
        kind: r?.kind === 'slab' && slabs.length ? 'slab' : 'flat', perFt: num(r?.perFt), slabs,
        bata: num(r?.bata), casing1: num(r?.casing1), casing2: num(r?.casing2), pvc5: num(r?.pvc5)
    };
}
export const ratesText = (rates) => {
    const r = cleanRates(rates);
    if (r.kind === 'slab') return `₹${r.slabs[0].rate} to ₹${r.slabs[r.slabs.length - 1].rate} per ft`;
    return r.perFt ? `₹${r.perFt} per ft` : 'Rate not written yet';
};

/** Check and build a rig we hire. Name and a drilling rate are a must. { rig } or { error }. */
export function makeHireRig(input, { existing = null, rigs = [], now = new Date() } = {}) {
    const name = clean(input?.name);
    if (!name) return { error: 'Enter the rig or owner name.' };
    if (rigs.some((r) => r && r.id !== existing?.id && nameKey(r.name) === nameKey(name))) return { error: `${name} is already in your rigs.` };
    const typed = clean(input?.phone, 30);
    const phone = typed ? cleanMobile(typed) : '';
    if (typed && !phone) return { error: mobileHelp(typed) };
    const err = rateError(input?.rates);
    if (err) return { error: err };
    const raw = String(input?.opening ?? '').replace(/[,₹\s]/g, '');
    const op = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(op) || op < 0 || op > 1e8) return { error: 'Enter the old balance in rupees.' };
    const at = now.toISOString();
    let id = existing?.id;
    if (!id) {
        const base = `hire_${hashString(nameKey(name)).replace(/[^a-z0-9]/gi, '_')}`;
        id = base;
        for (let i = 2; rigs.some((r) => r?.id === id); i += 1) id = `${base}_${i}`;
    }
    const rig = { ...(existing || { createdAt: at }), id, hire: true, name, phone, place: clean(input?.place, 120), rates: cleanRates(input?.rates), updatedAt: at };
    if (op > 0) rig.opening = { amount: Math.round(op), date: existing?.opening?.date || localDay(now) }; else delete rig.opening;
    return { rig };
}
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** What is wrong with typed rates, or ''. */
export function rateError(rates) {
    if (rates?.kind === 'slab') {
        const rows = (rates.slabs || []).filter((s) => num(s?.rate) || num(s?.span));
        if (!rows.length) return 'Enter the slab rates.';
        if (rows.some((s) => !num(s.rate))) return 'Enter ₹ per ft in every slab.';
        if (rows.slice(0, -1).some((s) => !num(s.span))) return 'Enter the feet of every slab.';
        return '';
    }
    return num(rates?.perFt) > 0 ? '' : 'Enter the drilling rate per ft.';
}

/* ------------------------------------------------------------------ what one bill costs */

const boresOfBill = (snap) => { const l = savedBores(snap); return l.length ? l : [snap || {}]; };

/** Drilling from this foot to that foot on the rig's rates: [{ i, from, to, ft, rate }]. The last slab goes on to the end. */
function pieces(rates, from, to) {
    if (to <= from) return [];
    if (rates.kind !== 'slab') return [{ i: 0, ft: to - from, rate: rates.perFt }];
    const out = [];
    let start = 0;
    rates.slabs.forEach((s, i) => {
        const end = i === rates.slabs.length - 1 || !s.span ? Infinity : start + s.span;
        const ft = Math.min(to, end) - Math.max(from, start);
        if (ft > 0) out.push({ i, ft, rate: s.rate, from: start + 1, to: end });
        start = end;
    });
    return out;
}

/** Casing feet of the bill: { casing1, casing2, pvc5 } (7" "Drilling only" = no pipe). */
export function pipeFeet(snap) {
    return Object.fromEntries(PIPES.map(([k, f]) => [k, k === 'casing1' && snap?.pvc7Mode === 'drill' ? 0 : num(snap?.[f])]));
}

/**
 * What we pay the rig for this bill. A re-bore pays only the feet below the old bore.
 * { lines: [{ key, ft?, rate?, amount, from?, to?, mine? }], total }
 */
export function rigCost(hire, snap) {
    const rates = cleanRates(hire?.rates);
    const lines = [];
    const bySlab = new Map();
    for (const b of boresOfBill(snap)) {
        const to = num(b?.totalDepth);
        const from = snap?.drillingType === 'repair' ? Math.min(num(b?.oldBoreDepth), to) : 0;
        for (const p of pieces(rates, from, to)) {
            const x = bySlab.get(p.i) || { key: 'drill', ...p, ft: 0 };
            x.ft += p.ft;
            bySlab.set(p.i, x);
        }
    }
    for (const x of [...bySlab.values()].sort((a, b) => a.i - b.i)) lines.push({ ...x, amount: Math.round(x.ft * x.rate) });
    for (const [key, ft] of Object.entries(pipeFeet(snap))) {
        if (!ft) continue;
        const mine = hire?.pipe?.[key] !== 'rig';
        lines.push({ key, ft, rate: mine ? 0 : rates[key], amount: mine ? 0 : Math.round(ft * rates[key]), mine });
    }
    const n = boreCount(snap);
    const works = lines.length > 0;
    if (rates.bata && works) lines.push({ key: 'bata', n, rate: rates.bata, amount: Math.round(rates.bata * n) });
    if (num(hire?.extra)) lines.push({ key: 'extra', amount: Math.round(num(hire.extra)) });
    return { lines, total: lines.reduce((t, l) => t + l.amount, 0) };
}

/** Our own pipes on this bill at what we paid for them: { pipes, amount, unknown } (unknown = no price known). */
export function ownPipes(hire, snap) {
    const pipeFt = num(hire?.pipeFt) || 20;
    const out = { pipes: 0, amount: 0, unknown: false };
    for (const [key, ft] of Object.entries(pipeFeet(snap))) {
        if (!ft || hire?.pipe?.[key] === 'rig') continue;
        const price = num(hire?.pipeRate?.[key]);
        out.pipes += ft / pipeFt;
        out.amount += (ft / pipeFt) * price;
        if (!price) out.unknown = true;
    }
    out.pipes = Math.round(out.pipes * 10) / 10;
    out.amount = Math.round(out.amount);
    return out;
}

/** The hire part of a bill being saved: its costs worked out from the bill's own feet. */
export function withCosts(hire, snap) {
    if (!hire?.id) return null;
    const own = ownPipes(hire, snap);
    const out = {
        id: String(hire.id), name: clean(hire.name), rates: cleanRates(hire.rates),
        pipe: Object.fromEntries(PIPES.map(([k]) => [k, hire.pipe?.[k] === 'rig' ? 'rig' : 'mine'])),
        pipeRate: Object.fromEntries(PIPES.map(([k]) => [k, num(hire.pipeRate?.[k])])), pipeFt: num(hire.pipeFt) || 20,
        extra: Math.round(num(hire.extra)), cost: rigCost(hire, snap).total, pipes: own.pipes, pipeCost: own.amount
    };
    const note = clean(hire.note, 200);
    if (note) out.note = note;
    return out;
}

const gstOf = (b) => (b?.snapshot?.gstEnabled ? Math.round(num(b.snapshot.gstAmount)) : 0);
/** Profit of one bill: what the party pays, less GST, the rig and our own pipes. */
export const billProfit = (b) => totalOf(b) - gstOf(b) - (Number(b?.hire?.cost) || 0) - (Number(b?.hire?.pipeCost) || 0);

/* ------------------------------------------------------------------ accounts */

/** Payments the party gave straight to the rig: [{ id, date, amount, hireId, bill }]. */
export function directPays(bills) {
    const out = [];
    for (const b of bills || []) {
        if (!live(b) || !isInvoice(b) || !Array.isArray(b.payments)) continue;
        for (const p of b.payments) {
            const amount = Math.round(Number(p?.amount) || 0);
            if (p?.mode === RIG_MODE && amount > 0) out.push({ id: p.id, date: String(p.date || '').slice(0, 10) || billDay(b), at: p.createdAt || '', amount, hireId: p.toRig || b.hire?.id || null, bill: b });
        }
    }
    return out;
}

/**
 * Every rig's account, the one used last first. due > 0 = we have to pay, < 0 = our advance is with them.
 * lines newest first: { kind: 'bill' | 'paid' | 'direct' | 'opening', date, amount (+ to pay, − paid), after, bill?, entry? }
 */
export function hireBooks({ rigs = [], bills = [], cash = [] } = {}) {
    const by = new Map();
    const of = (id, name) => {
        if (!by.has(id)) by.set(id, { id, name: name || 'Rig', phone: '', place: '', rec: null, hidden: false, lines: [], cost: 0, paid: 0, bores: 0 });
        return by.get(id);
    };
    for (const r of rigs) if (r?.id && !r.deleted) {
        Object.assign(of(r.id, r.name), { name: r.name || 'Rig', phone: r.phone || '', place: r.place || '', rec: r, hidden: r.hidden === true });
        if (num(r.opening?.amount)) of(r.id).lines.push({ kind: 'opening', date: String(r.opening.date || ''), at: '', amount: Math.round(num(r.opening.amount)) });
    }
    for (const b of bills || []) {
        if (!live(b) || !isInvoice(b) || !isHired(b)) continue;
        const x = of(b.hire.id, b.hire.name);
        x.bores += boreCount(b.snapshot);
        x.lines.push({ kind: 'bill', date: billDay(b), at: b.createdAt || '', amount: Math.round(Number(b.hire.cost) || 0), bill: b });
    }
    for (const p of directPays(bills)) if (p.hireId) of(p.hireId, p.bill.hire?.name).lines.push({ kind: 'direct', date: p.date, at: p.at, amount: -p.amount, bill: p.bill });
    for (const e of cash || []) {
        if (!e || e.deleted || e.hirePay !== true || !e.hireId || !(Number(e.amount) > 0)) continue;
        of(e.hireId, e.hireName).lines.push({ kind: 'paid', date: String(e.date || '').slice(0, 10), at: e.createdAt || '', amount: -Math.round(Number(e.amount)), entry: e });
    }
    const out = [...by.values()];
    for (const x of out) {
        x.lines.sort((a, b) => (a.kind === 'opening' ? -1 : b.kind === 'opening' ? 1 : 0) || a.date.localeCompare(b.date) || String(a.at).localeCompare(String(b.at)));
        let run = 0;
        for (const l of x.lines) { run += l.amount; l.after = run; if (l.amount > 0) x.cost += l.amount; else x.paid -= l.amount; }
        x.due = run;
        x.used = x.lines.reduce((m, l) => (l.date > m ? l.date : m), '');
        x.lines.reverse();
    }
    return out.sort((a, b) => b.used.localeCompare(a.used) || a.name.localeCompare(b.name));
}
/** What we have to pay in all (an advance with one rig does not lower another's), and to how many rigs. */
export function toPay(books) {
    const list = books.filter((b) => b.due > 0);
    return { total: list.reduce((t, b) => t + b.due, 0), rigs: list.length };
}

/* ------------------------------------------------------------------ the agent's month */

// Pipes we buy go into stock: they cost the month they are used in a bore, not the month they are bought.
const NOT_OTHER = new Set([HIRE_CAT.key, 'casing_pipes']);
/**
 * The month as an agent sees it: billed − GST − rig cost − our pipes − other expenses = profit.
 * noRig: final bills of the month without a hired rig (their cost is not in the profit yet).
 */
export function agentMonth({ bills = [], cash = [], month }) {
    const mine = bills.filter((b) => live(b) && isInvoice(b) && monthOf(billDay(b)) === month);
    const sum = (f) => Math.round(mine.reduce((t, b) => t + (Number(f(b)) || 0), 0));
    let other = 0;
    for (const e of cash) if (groupOf(e) && !NOT_OTHER.has(e.category) && monthOf(e.date) === month) other += Math.round(Number(e.amount));
    const x = { month, bills: mine.length, bores: mine.reduce((t, b) => t + boreCount(b.snapshot), 0), billed: sum(totalOf), gst: sum(gstOf), rig: sum((b) => b.hire?.cost), pipes: sum((b) => b.hire?.pipeCost), other,
        noRig: mine.filter((b) => !isHired(b)), due: sum(dueOf) };
    return { ...x, profit: x.billed - x.gst - x.rig - x.pipes - x.other };
}
