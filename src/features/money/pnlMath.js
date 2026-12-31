// Profit & Loss (owner, 31 Dec 2026): about how much every bore earned, the month, and what a price would bring.
// Pure: the lists of the phone in, numbers out. Nothing new is typed; learn.js learns the costs from what is there.
//   A bore   = its bill (without GST) − what it USED: diesel, casing pipes at the price paid, bit and hammer wear,
//              staff of that day, food of that day, the agent. Its own entries where they are there, else the learned
//              numbers. It is always "about": a guide, not an account.
//   A month  = its bores − what belongs to no bore: staff on the other days, EMI, service, papers, office and other
//              (owner's pick: EMI, papers and service only in the month). Pipes, bits and diesel still there cost nothing yet.
// The Money page counted what was PAID in the month (moneyMath.js moneyFor); "Spent" everywhere still does.
import { isHired } from '../../core/hired.js';
import { newFeet, savedBores, boreCount } from '../../core/bores.js';
import { isInvoice, billDay, totalOf } from '../report/reportMath.js';
import { pipesUsed } from '../stock/stockMath.js';
import { isFive } from '../stock/pipe5.js';
import { boreSpeed, SPEED } from '../work/workMath.js';
import { dieselCost } from '../dealers/dealerMath.js';
import { billProfit } from '../hire/hireMath.js';
import { wageOn } from '../workers/workersMath.js';
import { shareOf, rigOnDay } from '../workers/attendanceMath.js';
import { NAMES } from '../cash/expenseArt.js';
import { groupOf, moneyFor } from './moneyMath.js';
import { learnAll, costOf, known, COSTS } from './learn.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const sum = (list, f) => list.reduce((t, x) => t + f(x), 0);
export const dayNo = (ymd) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 864e5);
export const ymdOfNo = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
const ymdOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
const middle = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

/** Order on the pages; ic = the picture of the thing (one picture everywhere). */
export const LINES = Object.freeze([
    { g: 'diesel', label: 'Diesel', ic: 'fuel' },
    { g: 'pipes', label: 'Casing pipes', ic: 'cylinder' },
    { g: 'tools', label: 'Bit and hammer', ic: 'drill' },
    { g: 'staff', label: 'Staff', ic: 'hard-hat' },
    { g: 'food', label: 'Food', ic: 'utensils' },
    { g: 'agent', label: 'Agent', ic: 'handshake' }
]);
const FOOD = new Set([...NAMES.filter((n) => n.group === 'food').map((n) => n.key), 'bata']);
const WEAR = new Set(['bit_sharpening', 'hammer_parts']);
const TOOL_BUY = new Set(['bit_buy', 'hammer_buy', 'bits_hammers']);
const USED = new Set(['casing_pipes', ...TOOL_BUY, ...WEAR, ...FOOD, 'diesel_bunk']); // counted by what a bore used, or a debt paid later

/** About: nobody should take it for an exact account (owner). ₹500 steps, small ones ₹100. */
export const about = (n) => { const k = Math.abs(n) >= 5000 ? 500 : 100; return Math.round(n / k) * k || 0; };

const agentOf = (b) => Math.max(0, Math.round(num(b?.agent?.commission)));
const gstOf = (b) => (b?.snapshot?.gstEnabled ? Math.round(num(b.snapshot.gstAmount)) : 0);
const PIPE = [['p7', 'pvc7Cost', 'casing1'], ['p10', 'pvc10Cost', 'casing2'], ['p5', 'pvc5Cost', 'pvc5']];
/** Feet of our own pipe on a bill, by size, and what the party paid for it. */
function pipesOf(b) {
    const { p1, p2 } = pipesUsed(b);
    const s = b.snapshot || {};
    const ft = { p7: p1, p10: p2, p5: Math.max(0, num(s.pvc5Length)) };
    const sale = Object.fromEntries(PIPE.map(([k, cost]) => [k, ft[k] ? num(s[cost]) : 0]));
    return { ft, sale, all: ft.p7 + ft.p10 + ft.p5, sold: sale.p7 + sale.p10 + sale.p5 };
}
const SOLD_AT = { p7: 420, p10: 900, p5: 160 }; // until there are bills to see it from
/** What was paid for a foot of each size, through time: { p7: [{ t, ft: ₹ }], … }. A price that cannot be true (the price of
 *  the whole load in the box of one pipe, or of one foot) is left out and asked about: { odd: [{ id, t, size, pipe: ₹ }] }. */
function pipePrices(stock, bills, ok) {
    const sold = { p7: [], p10: [], p5: [] };
    for (const b of bills) { const p = pipesOf(b); for (const [k] of PIPE) if (p.ft[k] > 0 && p.sale[k] > 0) sold[k].push(p.sale[k] / p.ft[k]); }
    const usual = Object.fromEntries(PIPE.map(([k]) => [k, sold[k].length >= 3 ? middle(sold[k]) : SOLD_AT[k]]));
    const odd = [];
    const fits = (k, ft, e, day, len) => {
        if (ok[`pipe:${e.id}`] || (ft < 3 * usual[k] && ft > 0.12 * usual[k])) return true;
        odd.push({ id: e.id, t: dayNo(day), size: k, pipe: Math.round(ft * len), high: ft > usual[k], rig: e.rigId || null });
        return false;
    };
    const out = { p7: [], p10: [], p5: [] };
    for (const e of stock || []) {
        if (!e || e.deleted) continue;
        if (isFive(e)) {
            const per = num(e.cost) || (num(e.costPipe) && num(e.costPipe) / (num(e.pipeFt) || 20));
            if (e.kind === 'purchase' && per > 0 && ymdOk(e.day) && fits('p5', per, e, e.day, num(e.pipeFt) || 20)) out.p5.push({ t: dayNo(e.day), ft: per });
            continue;
        }
        if (e.type !== 'purchase' || !ymdOk(e.date)) continue;
        const len = num(e.pipeFt) || 20;
        if (num(e.cost1) > 0 && fits('p7', num(e.cost1) / len, e, e.date, len)) out.p7.push({ t: dayNo(e.date), ft: num(e.cost1) / len });
        if (num(e.cost2) > 0 && fits('p10', num(e.cost2) / len, e, e.date, len)) out.p10.push({ t: dayNo(e.date), ft: num(e.cost2) / len });
    }
    for (const list of Object.values(out)) list.sort((a, b) => a.t - b.t);
    return { ...out, odd };
}
/** The price paid last before that day; bought later only = the first one. */
const paidOn = (list, t) => { let p = list[0]?.ft || 0; for (const x of list) { if (x.t > t) break; p = x.ft; } return p; };
const PIPE_SHARE = 0.72; // never bought here: this part of the price it is sold at

/**
 * Everything learned from the lists of this phone.
 * fixes: { [billId]: { diesel, pipes, tools, staff, food, agent: ₹ } } the owner's pencil; ok: { [question id]: 1 } "nothing missing".
 * defaultRig: the rig of a bill without one. today: YYYY-MM-DD. until: learn only from what is up to that day (the self check).
 */
export function makeBook({ bills = [], cash = [], tools = [], stock = [], workers = [], attendance = [], fixes = {}, ok = {}, defaultRig = null, many = false, today, until = today }) {
    const t0 = dayNo(until);
    const rigOf = (x) => x?.rigId || defaultRig || null;
    const own = bills.filter((b) => b && !b.deleted && isInvoice(b) && !isHired(b) && ymdOk(billDay(b)));
    const prices = pipePrices(stock, own, ok);

    // ---- people: wages of the marked days, by rig and day
    const byId = new Map((workers || []).map((w) => [w?.id, w]));
    const wages = new Map(); // 'rig|day' → ₹
    const office = new Map(); // day → ₹ of people on no rig
    for (const a of attendance || []) {
        const w = byId.get(a?.workerId);
        if (!w || a.deleted || !ymdOk(a.date)) continue;
        const pay = wageOn(w, a.date) * shareOf(w, a.status, a.date);
        if (!(pay > 0)) continue;
        const rig = a.rigId || rigOnDay(w, a.date) || (many || w.type === 'office' ? null : defaultRig);
        if (w.type === 'office' || (many && !rig)) office.set(a.date, (office.get(a.date) || 0) + pay);
        else { const k = `${rig}|${a.date}`; wages.set(k, (wages.get(k) || 0) + pay); }
    }

    // ---- the entries
    const live = (cash || []).filter((e) => e && !e.deleted && ymdOk(e.date));
    const spend = [];
    const foodDay = new Map(); // 'rig|day' → ₹
    const noRig = many ? live.filter((e) => e.type === 'diesel' && !e.rigId).length > 0.1 * live.filter((e) => e.type === 'diesel').length : true;
    const works = new Set(own.map((b) => `${rigOf(b)}|${billDay(b)}`));
    const marked = [...works].filter((k) => wages.has(k)).length;
    const byMarks = marked >= 3 && marked >= 0.4 * works.size; // attendance is kept: wages paid are the same money again
    for (const e of live) {
        const t = dayNo(e.date);
        const add = (g, amount, more = {}) => spend.push({ id: e.id, t, g, amount, ...(ok[`high:${e.id}`] ? { sure: true } : {}), ...more });
        if (e.type === 'diesel') {
            if (e.source === 'vehicle' || !(dieselCost(e) > 0)) continue; // moved from one tank to another: bought before
            if (!noRig && !e.rigId) continue;
            add('diesel', dieselCost(e), { ...(num(e.litres) > 0 ? { litres: num(e.litres) } : {}), ...(noRig ? {} : { rig: e.rigId }) });
        } else if (e.type === 'wage' || e.type === 'advance') {
            if (!byMarks) add('staff', num(e.amount), many && e.rigId ? { rig: e.rigId } : {});
        } else if (e.type === 'expense') {
            if (FOOD.has(e.category)) {
                add('food', num(e.amount));
                const rig = e.rigId || (many ? null : defaultRig);
                if (rig || !many) { const k = `${rig}|${e.date}`; foodDay.set(k, (foodDay.get(k) || 0) + num(e.amount)); }
            } else if (WEAR.has(e.category)) add('tools', num(e.amount));
        }
    }
    // Bits and hammers by their own record (its price, less what came back); an entry without a record counts too.
    const boughtOn = new Set();
    for (const x of tools || []) {
        if (!x || x.deleted || !(num(x.price) > 0) || !ymdOk(x.purchasedOn)) continue;
        boughtOn.add(x.purchasedOn);
        const back = sum(x.dealerLog || [], (r) => (r?.result === 'refund' ? num(r.amount) : 0)) + num(x.soldAmount);
        if (num(x.price) - back > 0) spend.push({ id: x.id, t: dayNo(x.purchasedOn), g: 'tools', amount: num(x.price) - back });
    }
    for (const e of live) if (e.type === 'expense' && TOOL_BUY.has(e.category) && !boughtOn.has(e.date) && num(e.amount) > 0) spend.push({ id: e.id, t: dayNo(e.date), g: 'tools', amount: num(e.amount) });

    // ---- the bores
    const same = new Map();
    for (const b of own) { const k = `${rigOf(b)}|${billDay(b)}`; same.set(k, (same.get(k) || 0) + 1); }
    const fuelPrice = () => { const l = spend.filter((e) => e.g === 'diesel' && e.litres > 0).sort((a, b) => a.t - b.t); return (t) => { let p = l.length ? l[0].amount / l[0].litres : 92; for (const e of l) { if (e.t > t) break; p = e.amount / e.litres; } return p > 50 && p < 200 ? p : 92; }; };
    const priceOn = fuelPrice();
    const bores = own.map((b) => {
        const day = billDay(b);
        const k = `${rigOf(b)}|${day}`;
        const ft = newFeet(b.snapshot);
        const sp = boreSpeed(b.work, b.snapshot);
        const list = savedBores(b.snapshot);
        const fix = fixes[b.id] || {};
        const t = dayNo(day);
        const x = { id: b.id, t, rig: rigOf(b), ft, q: list.length > 1 && ft > 0 ? sum(list, (y) => (num(y.totalDepth) / 1000) ** 2) : undefined, day: 1 / same.get(k) };
        if (sp.hours > 0 && sp.hours <= 100 && !(sp.perHr > SPEED.most)) x.hrs = sp.hours;
        const staff = wages.get(k);
        const food = foodDay.get(k);
        if (staff > 0) x.staff = staff * x.day;
        if (food > 0) x.food = food * x.day;
        const sure = {};
        for (const g of COSTS) if (num(fix[g]) > 0 || fix[g] === 0) { sure[g] = true; x[g === 'diesel' ? 'litres' : g] = g === 'diesel' ? num(fix[g]) / priceOn(t) : num(fix[g]); }
        if (Object.keys(sure).length) x.sure = sure;
        return { b, x };
    });
    const L = learnAll({ bores: bores.map((y) => y.x), spend, today: t0 });

    // ---- casing: the price paid, the owner's pencil, else a part of the price it is sold at
    for (const { b } of bores) {
        const f = fixes[b.id]?.pipes;
        const p = pipesOf(b);
        if (num(f) > 0 && p.all > 0) for (const [k] of PIPE) if (p.ft[k] === p.all && !prices[k].length) prices[k].push({ t: dayNo(billDay(b)), ft: num(f) / p.all });
    }
    const lines = new Map();
    for (const { b, x } of bores) lines.set(b.id, lineOf(b, x, { L, prices, fix: fixes[b.id] || {}, today: t0 }));
    return { L, lines, spend, prices, wages, office, works, byMarks, live, bills, own, tools, defaultRig, many, today, rigOf, ok };
}

function lineOf(b, x, { L, prices, fix }) {
    const c = costOf(x, L);
    const p = pipesOf(b);
    const rows = c.rows.map((r) => ({
        g: r.g, y: fix[r.g] === 0 ? 0 : r.y, sd: fix[r.g] === 0 ? 0 : r.sd, own: r.own || fix[r.g] === 0,
        src: fix[r.g] !== undefined ? 'you' : r.g === 'staff' && r.own ? 'attendance' : r.g === 'food' && r.own ? 'entries' : r.g === 'diesel' && x.hrs ? 'hours' : L.models[r.g].from ? 'learned' : 'start'
    }));
    if (p.all > 0) {
        let y = 0; let guess = 0;
        for (const [k] of PIPE) { if (!p.ft[k]) continue; const paid = paidOn(prices[k], x.t); const v = p.ft[k] * paid || PIPE_SHARE * p.sale[k]; y += v; if (!paid) guess += v; }
        const mine = fix.pipes !== undefined;
        rows.push({ g: 'pipes', y: mine ? num(fix.pipes) : y, sd: mine ? 0 : 0.03 * y + 0.15 * guess, own: mine || !guess, src: mine ? 'you' : guess ? 'start' : 'paid', ft: p.all });
    }
    const agent = agentOf(b);
    if (agent > 0 || fix.agent !== undefined) rows.push({ g: 'agent', y: fix.agent !== undefined ? num(fix.agent) : agent, sd: 0, own: true, src: fix.agent !== undefined ? 'you' : 'bill' });
    const order = new Map(LINES.map((l, i) => [l.g, i]));
    for (const r of rows) r.y = Math.round(r.y);
    rows.sort((a, z) => z.y - a.y || order.get(a.g) - order.get(z.g));
    const gst = gstOf(b);
    const income = totalOf(b) - gst;
    const cost = sum(rows, (r) => r.y);
    const sd = Math.sqrt(sum(rows, (r) => r.sd ** 2));
    const profit = income - cost;
    const hours = x.ft > 0 ? c.hours : 0;
    return {
        id: b.id, bill: b, day: billDay(b), rig: x.rig, ft: Math.round(x.ft), bores: boreCount(b.snapshot), income, gst, rows, cost, profit, sd, low: profit - 1.28 * sd, high: profit + 1.28 * sd,
        hours: Math.round(hours * 10) / 10, timed: Boolean(x.hrs), perHour: hours >= 0.5 ? profit / hours : null, hourCost: hours >= 0.5 ? cost / hours : null, pipeFt: p.all, pipeSold: p.sold
    };
}

/** What belongs to no bore: label and picture. */
export const REST = Object.freeze({
    idle: { label: 'Staff on days without a bore', ic: 'hard-hat' }, office: { label: 'Office staff', ic: 'users' }, foodMore: { label: 'Food on other days', ic: 'utensils' },
    emi: { label: 'Loan EMI', ic: 'landmark' }, service: { label: 'Service and spares', ic: 'wrench' }, papers: { label: 'Papers (FC, insurance)', ic: 'file-text' }, other: { label: 'Office, travel and other', ic: 'receipt' }
});

/**
 * Profit & Loss of the days on(ymd) accepts, for all rigs (rig null) or one. Same names as moneyFor() where the
 * meaning is the same: { billed, gst, bores, got, toCollect, dueCount, profit, spent (what it cost), groups }.
 */
export function pnlFor(book, { on, rig = null, pre = [] }) {
    const paid = moneyFor({ bills: book.bills, pre, cash: book.live, tools: book.tools, rig, defaultRig: book.defaultRig, on });
    const lines = [...book.lines.values()].filter((l) => on(l.day) && (rig === null || l.rig === rig)).sort((a, b) => b.day.localeCompare(a.day) || String(b.bill.createdAt || '').localeCompare(String(a.bill.createdAt || '')));
    const used = LINES.map((g) => ({ ...g, amount: Math.round(sum(lines, (l) => sum(l.rows, (r) => (r.g === g.g ? r.y : 0)))), sure: lines.every((l) => l.rows.every((r) => r.g !== g.g || r.own)) })).filter((g) => g.amount > 0);
    const earned = Math.round(sum(lines, (l) => l.profit));
    const hired = rig === null ? book.bills.filter((b) => b && !b.deleted && isInvoice(b) && isHired(b) && on(billDay(b))) : [];
    const hire = Math.round(sum(hired, (b) => billProfit(b) - agentOf(b)));

    const rest = { idle: 0, office: 0, foodMore: 0, emi: 0, service: 0, papers: 0, other: 0 };
    let food = 0;
    for (const e of book.live) {
        const g = groupOf(e);
        if (!g || !on(e.date) || (rig !== null && (e.rigId || null) !== rig)) continue;
        if (FOOD.has(e.category)) food += num(e.amount);
        else if (['emi', 'service', 'papers', 'other'].includes(g) && !USED.has(e.category)) rest[g] += Math.round(num(e.amount));
    }
    if (book.byMarks) {
        for (const [k, v] of book.wages) { const at = k.lastIndexOf('|'); const r = k.slice(0, at); if (on(k.slice(at + 1)) && !book.works.has(k) && (rig === null || r === String(rig))) rest.idle += v; }
        if (rig === null) for (const [d, v] of book.office) if (on(d)) rest.office += v;
    }
    const foodUsed = used.find((g) => g.g === 'food')?.amount || 0;
    rest.foodMore = food > foodUsed * 1.05 ? food - foodUsed : 0;
    const more = Object.entries(REST).map(([key, x]) => ({ key, ...x, amount: Math.round(rest[key]) })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
    const fixed = sum(more, (x) => x.amount);
    const profit = earned + hire - fixed;
    const income = paid.billed - paid.gst;
    return {
        ...paid, paidOut: paid.spent, paidGroups: paid.groups, refunds: 0, lines, used, earned, hire, hired: hired.length, more, fixed, profit, income, spent: income - profit,
        groups: [...used.map((g) => ({ key: g.g, label: g.label, ic: g.ic, amount: g.amount })), ...more, ...(hired.length ? [{ key: 'hire', label: 'Rigs I hire', ic: 'rig', amount: Math.max(0, Math.round(sum(hired, (b) => totalOf(b) - gstOf(b))) - hire) }] : [])].filter((g) => g.amount > 0).sort((a, b) => b.amount - a.amount),
        feet: Math.round(sum(lines, (l) => l.ft)), hours: sum(lines, (l) => l.hours), lost: lines.filter((l) => l.profit < 0)
    };
}

/** Bores by depth, what a foot earned: [{ label, n, ft, perFt }] (only the ones with bores). */
export function byDepth(lines) {
    const bands = [['Below 300 ft', 0, 300], ['300 to 499 ft', 300, 500], ['500 to 699 ft', 500, 700], ['700 to 999 ft', 700, 1000], ['1,000 ft and more', 1000, Infinity]];
    return bands.map(([label, a, z]) => { const q = lines.filter((l) => l.ft > 0 && l.ft / l.bores >= a && l.ft / l.bores < z); const ft = sum(q, (l) => l.ft); return { label, n: sum(q, (l) => l.bores), ft, perFt: ft ? sum(q, (l) => l.profit) / ft : 0 }; }).filter((x) => x.n);
}
/** Why a bore earned little, in a few words; '' = nothing stands out. */
export function whyLow(l, L) {
    if (l.profit >= 0 && l.profit > 0.06 * l.income) return '';
    const row = (g) => l.rows.find((r) => r.g === g)?.y || 0;
    const usual = known(L, Math.max(200, l.ft)).speed;
    const out = [];
    if (l.ft && l.timed && l.ft / l.hours < 0.7 * usual) out.push(`Slow rock: ${l.hours} hours for ${l.ft.toLocaleString('en-IN')} ft`);
    if (l.ft < 250 && l.ft > 0) out.push(`Only ${l.ft} ft: staff and travel cost the same as for a deep one`);
    if (row('pipes') > l.pipeSold && l.pipeSold > 0) out.push('The pipes were sold below the price you paid');
    if (row('agent') > 0.1 * l.income) out.push('The agent got more than ₹10 of every ₹100');
    return out[0] || (row('diesel') > 0.55 * l.income ? 'More than half of the bill went to diesel' : 'The bill was low for its depth');
}

/** The usual numbers of the last bores, to start the price check. */
export function usualOf(book) {
    const all = [...book.lines.values()].filter((l) => l.ft > 0).sort((a, b) => b.day.localeCompare(a.day)).slice(0, 30);
    const rate = all.map((l) => (l.income - l.pipeSold) / l.ft).filter((v) => v > 0);
    const sold = all.filter((l) => l.pipeFt > 0);
    const n = sum(all, (l) => l.bores);
    return {
        ft: all.length ? Math.round(middle(all.map((l) => l.ft / l.bores)) / 50) * 50 || 50 : 500, pipe: sold.length ? Math.round(middle(sold.map((l) => l.pipeFt / l.bores)) / 20) * 20 : 40, rate: rate.length ? Math.max(5, Math.round(middle(rate) / 5) * 5) : 100,
        sell: sold.length ? middle(sold.map((l) => l.pipeSold / l.pipeFt)) || 420 : 420, perFt: all.length ? sum(all, (l) => l.profit) / Math.max(1, sum(all, (l) => l.ft)) : 0, n
    };
}
/** A price tried before saying yes: { rows, cost, profit, low (₹ a foot with no profit), usual (₹ a foot for the usual profit) }. */
export function tryPrice(book, { ft, pipe, rate, sell, perFt = 0 }) {
    const c = costOf({ ft, day: 1 }, book.L);
    const paid = paidOn(book.prices.p7, dayNo(book.today)) || PIPE_SHARE * sell;
    const rows = [...c.rows.map((r) => ({ g: r.g, y: Math.round(r.y) })), { g: 'pipes', y: Math.round(pipe * paid) }].filter((r) => r.y > 0);
    const cost = sum(rows, (r) => r.y);
    const drill = cost - pipe * sell;
    return { rows, cost, hours: c.hours, profit: Math.round(ft * rate + pipe * sell - cost), low: Math.max(0, Math.ceil(drill / ft)), usual: Math.max(0, Math.ceil(drill / ft + Math.max(0, perFt))) };
}

/** Things to ask the owner, newest first: a long time without diesel, an entry with one 0 too many. */
export function questions(book) {
    const out = [];
    const today = dayNo(book.today);
    for (const g of book.L.gaps) out.push({ id: `gap:${g.rig || ''}:${g.from}`, kind: 'gap', t: g.to, from: ymdOfNo(g.from + 1), to: ymdOfNo(g.to), rig: g.rig, bores: g.bores });
    for (const o of book.L.odd) if (today - o.t <= 120) out.push({ id: `high:${o.id}`, kind: 'high', t: o.t, day: ymdOfNo(o.t), entry: o.id, g: o.g, amount: o.y, usual: Math.round(o.usual) });
    for (const o of book.prices.odd) if (today - o.t <= 365) out.push({ id: `pipe:${o.id}`, kind: 'pipe', t: o.t, day: ymdOfNo(o.t), size: o.size, amount: o.pipe, high: o.high, rig: o.rig });
    return out.filter((q) => !book.ok[q.id]).sort((a, b) => b.t - a.t);
}

/** How near was it? What the app would have said a month ago for the last 30 days, beside what was then entered. null = too early to tell. */
export function selfCheck(input) {
    const today = dayNo(input.today);
    const old = makeBook({ ...input, until: ymdOfNo(today - 30) });
    const now = old.own.filter((b) => { const t = dayNo(billDay(b)); return t > today - 30 && t <= today; });
    if (now.length < 4 || old.L.n < 8) return null;
    const real = { diesel: sum(old.spend.filter((e) => e.g === 'diesel' && e.t > today - 30 && e.t <= today), (e) => e.amount), staff: 0, food: 0 };
    if (!real.diesel) return null;
    let staff = 0; let said = 0;
    const seen = new Map(); for (const b of now) { const k = `${old.rigOf(b)}|${billDay(b)}`; seen.set(k, (seen.get(k) || 0) + 1); }
    for (const b of now) {
        const k = `${old.rigOf(b)}|${billDay(b)}`; const l = old.lines.get(b.id);
        const c = costOf({ t: today - 30, rig: l.rig, ft: l.ft, day: 1 / seen.get(k), ...(l.timed ? { hrs: l.hours } : {}) }, old.L);
        said += c.rows.find((r) => r.g === 'diesel').y;
        const w = old.wages.get(k); if (w > 0) { real.staff += w / seen.get(k); staff += c.rows.find((r) => r.g === 'staff').y; }
    }
    const spent = real.diesel + real.staff;
    said += staff;
    return { said: Math.round(said), spent: Math.round(spent), off: Math.round((Math.abs(said - spent) / spent) * 100), staff: real.staff > 0, bores: now.length };
}
export { known };
