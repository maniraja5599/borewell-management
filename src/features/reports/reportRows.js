// Menu › Reports (owner, 23 Dec 2026, canvas "Dealers and reports" R1–R3): the lists behind each
// download. Pure: no DOM, no storage. Nothing here is saved; every number is worked out the same way as
// on its own page (reportMath, dealerMath, attendanceMath, workMath), so a report never disagrees with it.
//
// Each maker returns
//   { totals: [[label, value, tone]]   shown on screen and in the PDF boxes (values are ready text)
//     cols: [{ label, w, t, x }]       t: 'date' | 'text' | 'money' | 'num'; x: true = Excel only
//     rows: [[raw value]], foot: [raw value] or null, note, more: [{ name, cols, rows, foot }] }
import { isHired } from '../../core/hired.js';
import { boreCount, newFeet } from '../../core/bores.js';
import { isInvoice, billDay, totalOf, paidOf, dueOf, paymentsOf } from '../report/reportMath.js';
import { duesSummary } from '../home/homeMath.js';
import { SPEND_GROUPS, groupOf } from '../money/moneyMath.js';
import { moveTitle } from '../stock/moveMath.js';
import { DEALER_KINDS, billText, dealerLedger, yearTotals } from '../dealers/dealerMath.js';
import { byWorker, groupDays, halfDays, ledger } from '../workers/attendanceMath.js';
import { typeOf } from '../workers/workersMath.js';
import { boreSpeed } from '../work/workMath.js';
import { billNoCompare, dayText, gstDate } from '../gst/gstReport.js';

export const inr = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`; };
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const pad = (n) => String(n).padStart(2, '0');
const sum = (list, f) => list.reduce((s, x) => s + num(f(x)), 0);
const col = (label, w, t = 'text', x = false) => ({ label, w, t, x });
const live = (x) => !!x && !x.deleted;
const cust = (b) => (b.custName && b.custName !== 'Walk-in Customer' ? String(b.custName).trim() : '');
const place = (b) => [b.custLocation, b.custDistrict ? `${b.custDistrict} Dt` : ''].map((s) => String(s || '').trim()).filter(Boolean).join(', ');
const HOW = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };
const byDay = (day, no = () => '') => (a, b) => day(a).localeCompare(day(b)) || billNoCompare(no(a), no(b));

export const PERIODS = [
    { key: 'month', label: 'This month' }, { key: 'last', label: 'Last month' }, { key: 'one', label: 'One month' }, { key: 'three', label: '3 months' },
    { key: 'year', label: 'This year (Apr to Mar)' }, { key: 'dates', label: 'Choose dates' }
];

/** { from, to, label } of a choice. "3 months" = this month and the two before it; "One month" = month 'YYYY-MM'. */
export function periodRange(key, today, { from = '', to = '', month = '' } = {}) {
    const [y, m] = today.split('-').map(Number);
    const first = (yy, mm) => { const d = new Date(yy, mm - 1, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; };
    let a = first(y, m);
    let b = today;
    if (key === 'last') { a = first(y, m - 1); const d = new Date(y, m - 1, 0); b = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
    else if (key === 'one' && /^\d{4}-\d{2}$/.test(month) && month < today.slice(0, 7)) { const [yy, mm] = month.split('-').map(Number); a = `${month}-01`; b = `${month}-${pad(new Date(yy, mm, 0).getDate())}`; }
    else if (key === 'three') a = first(y, m - 2);
    else if (key === 'year') a = `${m >= 4 ? y : y - 1}-04-01`;
    else if (key === 'dates') { a = from || a; b = to || today; if (a > b) [a, b] = [b, a]; }
    return { from: a, to: b, label: a === b ? dayText(a) : `${dayText(a)} to ${dayText(b)}` };
}

const inside = (day, r) => !!day && day >= r.from && day <= r.to;

/** Every final bill with its balance. ctx: { bills, onRig(bill), rigName(bill) ('' = one rig) }. */
export function billsReport({ bills = [], onRig = () => true, rigName = null }, r) {
    const list = bills.filter((b) => live(b) && isInvoice(b) && onRig(b) && inside(billDay(b), r)).sort(byDay(billDay, (b) => b.billNo));
    const cols = [col('Date', 10, 'date'), col('Bill no.', 10), col('Customer', 20), col('Mobile', 13), col('Place', 22), ...(rigName ? [col('Rig', 12)] : []),
        col('Feet drilled', 11, 'num'), col('GST in bill', 11, 'money', true), col('Bill total', 12, 'money'), col('Received', 12, 'money'), col('Balance', 12, 'money')];
    const rows = list.map((b) => [billDay(b), b.billNo || '', cust(b), b.custPhone || '', place(b), ...(rigName ? [rigName(b)] : []),
        newFeet(b.snapshot), b.snapshot?.gstEnabled ? Math.round(num(b.snapshot.gstAmount)) : 0, totalOf(b), Math.round(paidOf(b)), Math.round(dueOf(b))]);
    const total = sum(list, totalOf); const got = Math.round(sum(list, paidOf)); const due = Math.round(sum(list, dueOf));
    return {
        count: list.length, cols, rows,
        totals: [['Bills', String(list.length), ''], ['Total', inr(total), ''], ['Balance', inr(due), due ? 'owe' : 'ok']],
        foot: ['Total', '', '', '', '', ...(rigName ? [''] : []), Math.round(sum(list, (b) => newFeet(b.snapshot))), sum(rows, (x) => x[rigName ? 7 : 6]), total, got, due],
        note: `Final bills only, by bill date. Received and Balance are as of today.${list.some((b) => b.snapshot?.drillingType === 'repair') ? ' Re-bore: only the new feet are counted.' : ''}`
    };
}

/** Money customers paid, by the day it came. */
export function paymentsReport({ bills = [], onRig = () => true, rigName = null }, r) {
    const list = [];
    for (const b of bills) {
        if (!live(b) || !isInvoice(b) || !onRig(b)) continue;
        for (const p of paymentsOf(b)) if (inside(p.date, r)) list.push({ ...p, b });
    }
    list.sort(byDay((x) => x.date, (x) => x.b.billNo));
    const total = Math.round(sum(list, (p) => p.amount));
    const modes = new Map();
    for (const p of list) { const m = modes.get(p.mode) || { n: 0, amount: 0 }; m.n += 1; m.amount += p.amount; modes.set(p.mode, m); }
    const ways = [...modes].sort((a, b) => b[1].amount - a[1].amount);
    return {
        count: list.length,
        cols: [col('Date', 10, 'date'), col('Bill no.', 10), col('Customer', 24), col('Mobile', 13), ...(rigName ? [col('Rig', 12)] : []), col('How', 12), col('Amount', 13, 'money')],
        rows: list.map((p) => [p.date, p.b.billNo || '', cust(p.b), p.b.custPhone || '', ...(rigName ? [rigName(p.b)] : []), p.mode, Math.round(p.amount)]),
        totals: [['Payments', String(list.length), ''], ['Received', inr(total), 'ok']],
        boxes: ways.slice(0, 4).map(([k, m]) => [k, inr(m.amount)]),
        foot: ['Total', '', '', '', ...(rigName ? [''] : []), '', total],
        note: 'Money received on final bills, by the day it was received.',
        more: [{ name: 'Cash, UPI, bank', cols: [col('How', 18), col('Payments', 10, 'num'), col('Amount', 14, 'money')], rows: ways.map(([k, m]) => [k, m.n, Math.round(m.amount)]), foot: ['Total', list.length, total] }]
    };
}

/** Customers who still have to pay, the oldest first. Always as of today. */
export function collectReport({ bills = [], onRig = () => true, rigName = null, today }) {
    const all = bills.filter((b) => live(b) && isInvoice(b) && onRig(b));
    const mine = all.filter((b) => dueOf(b) > 0);
    const d = duesSummary(all, today); // the paid ones too: two customers with the same name stay two (as on Home)
    const open = [...mine].sort(byDay(billDay, (b) => b.billNo));
    return {
        count: d.count,
        cols: [col('Customer', 24), col('Mobile', 14), col('Place', 22), col('Bills', 8, 'num'), col('Oldest (days)', 11, 'num'), col('To collect', 14, 'money')],
        rows: d.customers.map((c) => [c.name, c.phone, c.place, c.bills, c.days, Math.round(c.due)]),
        totals: [['Customers', String(d.count), ''], ['To collect', inr(d.total), d.total ? 'owe' : 'ok']],
        boxes: [['0 to 30 days', inr(d.buckets.fresh)], ['31 to 90 days', inr(d.buckets.mid)], ['Over 90 days', inr(d.buckets.old)]],
        foot: ['Total', '', '', open.length, '', Math.round(d.total)],
        note: 'All final bills with a balance today, the oldest first.',
        more: [{
            name: 'Bills', cols: [col('Date', 11, 'date'), col('Bill no.', 11), col('Customer', 24), col('Mobile', 14), ...(rigName ? [col('Rig', 13)] : []), col('Bill total', 13, 'money'), col('Received', 13, 'money'), col('Balance', 13, 'money')],
            rows: open.map((b) => [billDay(b), b.billNo || '', cust(b), b.custPhone || '', ...(rigName ? [rigName(b)] : []), totalOf(b), Math.round(paidOf(b)), Math.round(dueOf(b))]),
            foot: ['Total', '', '', '', ...(rigName ? [''] : []), sum(open, totalOf), Math.round(sum(open, paidOf)), Math.round(sum(open, dueOf))]
        }]
    };
}

/** Money spent, by date and by type (the groups of the Money page). rig: null = all. */
export function expensesReport({ cash = [], rig = null, rigName = null, moveText = moveTitle }, r) {
    const mine = cash.filter((e) => live(e) && inside(String(e.date || '').slice(0, 10), r) && (rig === null || (e.rigId || null) === rig));
    const list = mine.map((e) => ({ e, g: groupOf(e) })).filter((x) => x.g).sort((a, b) => a.e.date.localeCompare(b.e.date) || String(a.e.createdAt || '').localeCompare(String(b.e.createdAt || '')));
    // One rig: stock that came from or went to another rig counts too (for all rigs it adds up to 0).
    const moves = rig === null ? [] : mine.filter((e) => e.type === 'move' && num(e.amount));
    const moved = Math.round(sum(moves, (e) => num(e.amount)));
    const later = mine.filter((e) => e.payLater === true && !(num(e.amount) > 0)).length;
    const total = sum(list, (x) => Math.round(num(x.e.amount))) + moved;
    const groups = SPEND_GROUPS.map((g) => { const of = list.filter((x) => x.g === g.key); return { label: g.label, n: of.length, amount: sum(of, (x) => Math.round(num(x.e.amount))) }; }).filter((g) => g.n).sort((a, b) => b.amount - a.amount);
    const label = Object.fromEntries(SPEND_GROUPS.map((g) => [g.key, g.label]));
    const what = (e) => (e.type === 'diesel' ? [e.vehicleName || '', num(e.litres) ? `${num(e.litres).toLocaleString('en-IN')} L` : '', e.bunk || '', e.note || ''] : e.type === 'expense' ? [e.categoryLabel || e.category || '', e.note || ''] : [e.type === 'advance' ? 'Advance' : 'Wages', e.workerName || '', e.note || '']).filter(Boolean).join(' · ');
    return {
        count: list.length + moves.length,
        cols: [col('Date', 10, 'date'), col('Type', 17), col('What', 36), ...(rigName ? [col('Rig', 12)] : []), col('Given by', 15), col('How', 8), col('Amount', 12, 'money')],
        rows: list.map(({ e, g }) => [String(e.date).slice(0, 10), label[g], what(e), ...(rigName ? [rigName(e)] : []), e.holderName || '', HOW[e.paidBy] || '', Math.round(num(e.amount))])
            .concat(moves.map((e) => [String(e.date).slice(0, 10), 'Moved stock', [moveText(e), e.note || ''].filter(Boolean).join(' · '), ...(rigName ? [rigName(e)] : []), e.holderName || '', 'Not cash', Math.round(num(e.amount))]))
            .sort((a, b) => a[0].localeCompare(b[0])),
        totals: [['Entries', String(list.length + moves.length), ''], ['Total', inr(total), '']],
        boxes: groups.slice(0, 4).map((g) => [g.label, inr(g.amount)]),
        foot: ['Total', '', '', ...(rigName ? [''] : []), '', '', total],
        note: later ? `${later} diesel bill${later === 1 ? '' : 's'} on credit not counted here: ${later === 1 ? 'it counts' : 'they count'} on the day you pay the bunk.` : 'By the day the money was paid.',
        more: [{ name: 'By type', cols: [col('Type', 24), col('Entries', 10, 'num'), col('Amount', 14, 'money')], rows: [...groups.map((g) => [g.label, g.n, g.amount]), ...(moves.length ? [['Moved stock', moves.length, moved]] : [])], foot: ['Total', list.length + moves.length, total] }]
    };
}

const KIND = Object.fromEntries(DEALER_KINDS.map((k) => [k.key, k.label]));
const lineWhat = (l) => (l.kind === 'opening' ? `Old balance ${inr(l.amount)}` : l.kind === 'buy' ? billText(l.bill) : l.kind === 'pay' ? 'You paid' : `Refund ${inr(l.amount)}: ${[l.tool?.tool, l.tool?.code].filter(Boolean).join(' ')}`);
const lineHow = (l) => { const e = l.entry || l.paidBy; return l.kind === 'refund' ? (l.effect ? 'Off the balance' : 'Money back') : l.kind === 'buy' && l.effect ? 'Pay later' : e ? [HOW[e.paidBy] || 'Cash', e.holderName || ''].filter(Boolean).join(' · ') : l.kind === 'buy' ? 'Paid' : ''; };
/** What a line adds to Bought and to Paid (a purchase paid at once is both), same as on the dealer's page: an old balance and a refund are neither. */
const lineSides = (l) => ({ bought: l.kind === 'buy' ? l.amount : 0, paid: l.kind === 'pay' ? l.amount : l.kind === 'buy' && !l.effect ? l.amount : 0 });

/**
 * Dealers. books = dealerBooks(); dealer = one book's key ('' = all), kind = one DEALER_KINDS key ('' = every kind).
 * To pay = what was owed at the end of the dates.
 */
export function dealersReport({ books = [], dealer = '', kind = '', full = true, today, rigName = null }, r) {
    const one = dealer ? books.find((b) => b.key === dealer) : null;
    const work = (one ? [one] : dealer ? [] : books.filter((b) => !kind || b.sells.includes(kind))).map((b) => {
        const lines = [...dealerLedger(b, { full, today }).lines].reverse().filter((l) => !l.date || l.date <= r.to);
        const now = lines.filter((l) => l.date >= r.from); // a line with no date sits in the balance before
        const before = lines.filter((l) => l.date < r.from);
        return { b, now, start: before.length ? before[before.length - 1].after : 0, end: lines.length ? lines[lines.length - 1].after : 0, t: yearTotals(now) };
    });
    const allCols = [col('Date', 10, 'date'), ...(one ? [] : [col('Dealer', 22)]), col('What', 26), col('Bill no.', 10), ...(rigName ? [col('Rig', 12)] : []), col('How', 16), col('Bought', 12, 'money'), col('Paid', 12, 'money'), col('To pay', 12, 'money')];
    const lineRow = (x, l) => { const s = lineSides(l); return [l.date, ...(one ? [] : [x.b.name]), lineWhat(l), l.bill?.billNo || '', ...(rigName ? [rigName(l.bill || l.entry || {})] : []), lineHow(l), s.bought, s.paid, l.after]; };
    const bought = sum(work, (x) => x.t.bought); const paid = sum(work, (x) => x.t.paid); const due = sum(work, (x) => Math.max(0, x.end));
    const totals = [['Bought', inr(bought), ''], ['Paid', inr(paid), 'ok'], ['To pay', inr(due), due ? 'owe' : 'ok']];
    const note = `To pay is what was left on ${dayText(r.to)}.${full ? '' : ' Bills and payments of your rigs only.'}`;
    if (one) {
        const x = work[0];
        const start = x.start ? [[r.from, 'Balance before', '', ...(rigName ? [''] : []), '', 0, 0, x.start]] : [];
        return { count: x.now.length + start.length, totals, cols: allCols, rows: [...start, ...x.now.map((l) => lineRow(x, l))], foot: ['Total', '', '', ...(rigName ? [''] : []), '', sum(x.now, (l) => lineSides(l).bought), sum(x.now, (l) => lineSides(l).paid), x.end], note };
    }
    const list = work.filter((x) => x.now.length || x.end).sort((a, b) => b.end - a.end || a.b.name.localeCompare(b.b.name));
    const every = list.flatMap((x) => x.now.map((l) => ({ x, l }))).sort((a, b) => a.l.date.localeCompare(b.l.date));
    return {
        count: list.length, totals, note,
        boxes: [['Dealers', String(list.length)]],
        cols: [col('Dealer', 24), col('Buys', 20), col('Mobile', 13), col('Place', 20), col('GST number', 18, 'text', true), col('Bills', 7, 'num'), col('Bought', 12, 'money'), col('Paid', 12, 'money'), col('To pay', 12, 'money')],
        rows: list.map((x) => [x.b.name, x.b.sells.map((k) => KIND[k]).join(', '), x.b.phone || '', x.b.place || '', x.b.rec?.gst || '', x.t.count, x.t.bought, x.t.paid, x.end]),
        foot: ['Total', '', '', '', '', sum(list, (x) => x.t.count), bought, paid, sum(list, (x) => x.end)],
        more: [{ name: 'Every bill and payment', cols: allCols, rows: every.map(({ x, l }) => lineRow(x, l)), foot: null }]
    };
}

/** Staff: salary, given, balance. worker = one id ('' = all). rig: null = all. Balance = at the end of the dates. */
export function staffReport({ workers = [], attendance = [], cash = [], worker = '', rig = null, rigName = null }, r) {
    const of = byWorker(attendance, cash);
    const pick = workers.filter((w) => live(w) && w.id && (worker ? w.id === worker : rig === null || (w.rigId || null) === rig));
    const work = pick.map((w) => {
        const [att, money] = of(w.id);
        const all = ledger(w, att, money, { until: r.to });
        return { w, now: ledger(w, att, money, { from: r.from, until: r.to }), end: all.balance, lines: all.lines };
    });
    const given = (x) => x.now.advances + x.now.paid;
    const list = work.filter((x) => worker || x.now.lines.length || x.end || x.w.status !== 'left').sort((a, b) => String(a.w.name || '').localeCompare(String(b.w.name || '')));
    const earned = sum(list, (x) => x.now.earned); const gave = sum(list, given); const end = sum(list, (x) => x.end);
    const totals = [['Salary', inr(earned), ''], ['Given', inr(gave), 'ok'], [end < 0 ? 'Advance left' : 'To pay', inr(Math.abs(end)), end > 0 ? 'owe' : 'ok']];
    const note = `Salary from attendance. Balance on ${dayText(r.to)}: what you still have to give; with a minus, advance they still have to work off.`;
    const lineCols = [col('Date', 11, 'date'), ...(worker ? [] : [col('Name', 20)]), col('What', 30), col('How', 18), col('Salary', 12, 'money'), col('Given', 12, 'money'), ...(worker ? [col('Balance', 12, 'money')] : [])];
    const what = (l) => (l.kind === 'days' ? `Worked ${halfDays(l.days)} day${l.days === 1 ? '' : 's'}${l.from === l.to ? '' : ` (${Number(l.from.slice(8))} to ${dayText(l.to)})`}` : l.kind === 'opening' ? 'Old advance' : l.kind === 'moved' ? `Before this rig: ${l.sign > 0 ? 'to pay' : 'advance'} ${inr(l.amount)}` : l.kind === 'advance' ? 'Advance given' : 'Wages given');
    const lineRows = (x) => [...groupDays(x.lines.filter((l) => l.date >= r.from))].reverse().map((l) => [l.to || l.date, ...(worker ? [] : [x.w.name || '']), what(l), l.entry ? [HOW[l.entry.paidBy] || 'Cash', l.entry.holderName || ''].filter(Boolean).join(' · ') : '', l.kind === 'days' ? l.amount : 0, l.kind === 'days' || l.kind === 'moved' ? 0 : l.amount, ...(worker ? [l.after] : [])]);
    if (worker) {
        const x = work[0];
        if (!x) return { count: 0, totals, cols: lineCols, rows: [], foot: null, note };
        const rows = lineRows(x);
        const old = x.end - x.now.balance;
        if (old) rows.unshift([r.from, 'Balance before', '', 0, 0, old]);
        return { count: rows.length, totals, cols: lineCols, rows, foot: ['Total', '', '', earned, gave, x.end], note };
    }
    return {
        count: list.length, totals, note,
        boxes: [['Staff', String(list.length)]],
        cols: [col('Name', 22), col('Work', 14), ...(rigName ? [col('Rig', 13)] : []), col('Mobile', 13), col('Days', 8, 'num'), col('Salary', 12, 'money'), col('Advance', 12, 'money'), col('Wages given', 12, 'money'), col('Balance', 12, 'money')],
        rows: list.map((x) => [x.w.name || '', typeOf(x.w.type).label, ...(rigName ? [rigName(x.w)] : []), x.w.phone || '', x.now.days, x.now.earned, x.now.advances, x.now.paid, x.end]),
        foot: ['Total', '', ...(rigName ? [''] : []), '', sum(list, (x) => x.now.days), earned, sum(list, (x) => x.now.advances), sum(list, (x) => x.now.paid), end],
        more: [{ name: 'Every line', cols: lineCols, rows: list.flatMap(lineRows).sort((a, b) => a[0].localeCompare(b[0])), foot: null }]
    };
}

/** Every bore with its work details. perHr(bill) = the rig's diesel per hour. No money: managers and drivers open it too. */
export function workReport({ bills = [], workers = [], tools = [], onRig = () => true, rigName = null, perHr = () => 0 }, r) {
    const name = new Map(workers.filter(Boolean).map((w) => [w.id, w.name || '']));
    const tool = new Map(tools.filter(Boolean).map((t) => [t.id, [t.brand, t.code].filter(Boolean).join(' ')]));
    const list = bills.filter((b) => live(b) && isInvoice(b) && !isHired(b) && onRig(b) && inside(billDay(b), r)).sort(byDay(billDay, (b) => b.billNo)).map((b) => {
        const sp = boreSpeed(b.work, b.snapshot);
        const hours = sp.hours || 0;
        return { b, sp, hours, diesel: hours ? Math.round(hours * perHr(b)) : 0 };
    });
    const r1 = (n) => Math.round(n * 10) / 10;
    const feet = Math.round(sum(list, (x) => x.sp.newFt)); const hours = r1(sum(list, (x) => x.hours)); const diesel = sum(list, (x) => x.diesel);
    const missing = list.filter((x) => !x.b.work).length;
    const bores = sum(list, (x) => boreCount(x.b.snapshot)); // one line = one bill; it can hold several bores
    const kind = (s) => { const n = boreCount(s); const re = s?.drillingType === 'repair'; return n > 1 ? `${n} ${re ? 're-bores' : 'bores'}` : re ? 'Re-bore' : 'New bore'; };
    return {
        count: list.length,
        totals: [['Bores', String(bores), ''], ['Feet', feet.toLocaleString('en-IN'), ''], ['Hours', hours.toLocaleString('en-IN'), '']],
        boxes: [['Diesel, about', `${diesel.toLocaleString('en-IN')} L`]],
        cols: [col('Date', 10, 'date'), col('Bill no.', 10), col('Customer', 18), col('Place', 19), ...(rigName ? [col('Rig', 11)] : []), col('Work', 9), col('Feet drilled', 8, 'num'), col('Hours', 7, 'num'), col('Feet per hour', 8, 'num'), col('Diesel, about (L)', 9, 'num'), col('Operator', 14), col('Bit', 14), col('Water (inch)', 8, 'num', true), col('Note', 24, 'text', true)],
        rows: list.map(({ b, sp, hours: h, diesel: d }) => [billDay(b), b.billNo || '', cust(b), place(b), ...(rigName ? [rigName(b)] : []), kind(b.snapshot), Math.round(sp.newFt), h, h ? sp.perHr || 0 : 0, d,
            [b.work?.operatorId, b.work?.operator2Id].map((x) => name.get(x)).filter(Boolean).join(', '), (b.work?.bits || []).map((x) => tool.get(x?.toolId)).filter(Boolean).join(', '), num(b.work?.waterIn), b.work?.note || '']),
        foot: ['Total', '', '', '', ...(rigName ? [''] : []), '', feet, hours, hours ? Math.round(sum(list.filter((x) => x.hours), (x) => x.sp.newFt) / hours) : 0, diesel, '', '', '', ''],
        note: `Diesel is worked out from the hours, not measured.${list.some((x) => x.b.snapshot?.drillingType === 'repair') ? ' A re-bore counts its new feet only.' : ''}${missing ? ` ${missing} bill${missing === 1 ? ' has' : 's have'} no work details yet.` : ''}`
    };
}

/** Screen text of a cell. */
export const cellText = (v, t) => (v === '' || v === null || v === undefined ? '' : t === 'money' ? inr(v) : t === 'num' ? (v ? num(v).toLocaleString('en-IN') : '—') : t === 'date' ? (/^\d{4}-/.test(v) ? gstDate(v) : String(v)) : String(v));
const cellRaw = (v, t) => (t === 'date' && /^\d{4}-/.test(String(v)) ? gstDate(v) : v ?? '');

/** The numbers on top of a file: the screen's totals and more, or the list's own order (head). */
const headOf = (rep) => (rep.head || [...rep.totals, ...(rep.boxes || [])]).map(([k, v]) => [k, v]);

/** The Excel sheets: the list first (heads stay on top), then its extra lists, then what the file is about. */
export function reportSheets(rep, about) {
    const sheet = ({ name, cols, rows, foot }) => ({
        name, widths: cols.map((c) => Math.max(8, Math.round(c.w * 1.15))),
        rows: [cols.map((c) => c.label), ...rows.map((r) => r.map((v, i) => cellRaw(v, cols[i].t))), ...(foot ? [{ cells: foot.map((v) => v ?? ''), bold: true }] : [])]
    });
    return [
        sheet({ name: about.title, ...rep }), ...(rep.more || []).map(sheet),
        { name: 'About', widths: [22, 44], rows: [['Report', about.title], ['Business', about.company || ''], ...(about.choice ? [['Which', about.choice]] : []), ['Dates', about.period], ...(about.rig ? [['Rig', about.rig]] : []), ['Made on', dayText(about.today)], [], ...headOf(rep), [], [rep.note || '']] }
    ];
}

/** The PDF table (ui/tablePdf.js); a file with more lists in it (Full report) is a list of tables. */
export function reportPdf(rep, about) {
    const lists = (rep.more || []).filter((m) => m.pdf);
    const one = onePdf(rep, about);
    return lists.length ? [one, ...lists.map((m) => onePdf({ totals: [], ...m }, { ...about, title: m.name }))] : one;
}
function onePdf(rep, about) {
    const keep = rep.cols.map((c, i) => (c.x ? -1 : i)).filter((i) => i >= 0);
    const line = (r) => keep.map((i) => cellText(r[i], rep.cols[i].t));
    return {
        company: about.company, sub: [about.choice, about.rig].filter(Boolean).join(' · '), title: about.title, period: about.period,
        boxes: headOf(rep),
        cols: keep.map((i) => ({ label: rep.cols[i].label, w: rep.cols[i].w, num: ['money', 'num'].includes(rep.cols[i].t) })),
        rows: rep.rows.map(line), foot: rep.foot ? line(rep.foot) : null, note: rep.note
    };
}
