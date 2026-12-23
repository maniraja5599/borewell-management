// Reports › Rigs I hire (owner, 24 Dec 2026, canvas "Hired rig report"): one rig's account to give to that rig,
// the owner's own copy with the party's price and the profit, or all rigs together. Pure, like reportRows.js.
// The rig's file must never hold a party price, a profit, a bill number or our own notes.
import { boreCount, newFeet } from '../../core/bores.js';
import { billDay, totalOf } from '../report/reportMath.js';
import { billProfit, ownPipes } from '../hire/hireMath.js';
import { dayText } from '../gst/gstReport.js';
import { inr } from './reportRows.js';

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const sum = (list, f) => list.reduce((s, x) => s + num(f(x)), 0);
const col = (label, w, t = 'text', x = false) => ({ label, w, t, x });
const HOW = { cash: 'cash', upi: 'UPI', bank: 'bank' };
const count = (n, one) => `${n.toLocaleString('en-IN')} ${one}${n === 1 ? '' : 's'}`;
const ftText = (n) => `${n.toLocaleString('en-IN')} ft`;
const party = (b) => (b?.custName && b.custName !== 'Walk-in Customer' ? String(b.custName).trim() : '') || 'Party';
const feet = (b) => Math.round(num(newFeet(b.snapshot)));
const gst = (b) => (b.snapshot?.gstEnabled ? Math.round(num(b.snapshot.gstAmount)) : 0);
function boreText(b) {
    const n = boreCount(b.snapshot);
    const kind = b.snapshot?.drillingType === 'repair' ? 're-bore' : 'bore';
    return [String(b.custLocation || '').trim() || party(b), n > 1 ? `${n} ${kind}s` : kind].join(' ');
}
/** What a line says. toRig: the words the rig reads. */
const lineText = (l, toRig) => (l.kind === 'bill' ? boreText(l.bill) : l.kind === 'direct' ? `${party(l.bill)} paid ${toRig ? 'you' : 'the rig'}` : `Paid by ${HOW[l.entry?.paidBy] || 'cash'}`);
const byDay = (a, b) => a.date.localeCompare(b.date);

/** One rig in these dates. The old balance is from before the app, so it is always in the balance before. */
function cut(b, r) {
    const all = [...b.lines].reverse().filter((l) => l.kind === 'opening' || l.date <= r.to);
    const now = all.filter((l) => l.kind !== 'opening' && l.date >= r.from);
    const before = all.filter((l) => !now.includes(l));
    const bills = now.filter((l) => l.kind === 'bill');
    const pays = now.filter((l) => l.kind !== 'bill');
    return {
        b, now, bills, pays, start: before.length ? before[before.length - 1].after : 0, end: all.length ? all[all.length - 1].after : 0,
        bores: sum(bills, (l) => boreCount(l.bill.snapshot)), feet: sum(bills, (l) => feet(l.bill)), cost: sum(bills, (l) => l.amount), paid: sum(pays, (l) => -l.amount)
    };
}
const due = (n) => [n < 0 ? 'Advance' : 'To pay', inr(Math.abs(n)), n > 0 ? 'owe' : 'ok'];

/** books = hireNow(app); rig = one book's id ('' = all rigs); me = the owner's own copy (one rig only). */
export function hiredReport({ books = [], rig = '', me = false }, r) {
    const on = dayText(r.to);
    if (!rig) {
        const list = books.map((b) => cut(b, r)).filter((x) => x.now.length || x.end).sort((a, b) => b.end - a.end || a.b.name.localeCompare(b.b.name));
        const cost = sum(list, (x) => x.cost); const paid = sum(list, (x) => x.paid);
        const owed = sum(list, (x) => Math.max(0, x.end)); const adv = sum(list, (x) => Math.max(0, -x.end));
        const ft = sum(list, (x) => x.feet); const bores = sum(list, (x) => x.bores);
        const every = list.flatMap((x) => x.now.map((l) => ({ x, l }))).sort((a, b) => byDay(a.l, b.l));
        return {
            count: list.length,
            totals: [['Rig cost', inr(cost), ''], ['Paid', inr(paid), 'ok'], ['To pay', inr(owed), owed ? 'owe' : 'ok']],
            head: [['Rigs', String(list.length)], ['Feet', ftText(ft)], ['Rig cost', inr(cost)], ['Paid', inr(paid)], ['To pay', inr(owed)], ...(adv ? [['My advance', inr(adv)]] : [])],
            cols: [col('Rig', 24), col('Place', 18), col('Mobile', 13, 'text', true), col('Bores', 7, 'num'), col('Feet', 9, 'num'), col('Rig cost', 12, 'money'), col('Paid', 12, 'money'), col('To pay', 12, 'money')],
            rows: list.map((x) => [x.b.name, x.b.place || '', x.b.phone || '', x.bores, x.feet, x.cost, x.paid, x.end]),
            foot: ['Total', '', '', bores, ft, cost, paid, sum(list, (x) => x.end)],
            hint: `${count(list.length, 'rig')}. Every rig is in this file, so it is only for you.`,
            note: `To pay is what was left on ${on}.${adv ? ' A minus is your advance with that rig.' : ''}`,
            more: [{ name: 'Every bore and payment', cols: [col('Date', 10, 'date'), col('Rig', 24), col('What', 28), col('Bill no.', 10), col('Feet', 9, 'num'), col('Rig cost', 12, 'money'), col('Paid', 12, 'money')],
                rows: every.map(({ x, l }) => [l.date, x.b.name, lineText(l), l.bill?.billNo || '', l.kind === 'bill' ? feet(l.bill) : 0, l.kind === 'bill' ? l.amount : 0, l.kind === 'bill' ? 0 : -l.amount]), foot: ['Total', '', '', '', ft, cost, paid] }]
        };
    }
    const book = books.find((b) => b.id === rig);
    const x = cut(book || { lines: [] }, r);
    if (me) {
        const list = x.bills.map((l) => l.bill);
        const total = sum(list, totalOf); const tax = sum(list, gst); const pipes = sum(list, (b) => b.hire?.pipeCost); const profit = sum(list, billProfit);
        const noPrice = list.filter((b) => ownPipes(b.hire, b.snapshot).unknown).length;
        const taxCol = tax ? [col('GST', 10, 'money')] : [];
        return {
            count: list.length || x.pays.length,
            totals: [['Party bills', inr(total), ''], ['Rig cost', inr(x.cost), ''], [profit < 0 ? 'Loss' : 'Profit', inr(Math.abs(profit)), profit < 0 ? 'owe' : 'ok']],
            head: [['Party bills', inr(total)], ...(tax ? [['GST', inr(tax)]] : []), ['Rig cost', inr(x.cost)], ['My pipes', inr(pipes)], [profit < 0 ? 'Loss' : 'Profit', inr(Math.abs(profit))], [`${due(x.end)[0]} (rig)`, due(x.end)[1]]],
            cols: [col('Date', 10, 'date'), col('Party', 18), col('Place', 17), col('Bill no.', 10), col('Feet', 8, 'num'), col('Party bill', 12, 'money'), ...taxCol, col('Rig cost', 12, 'money'), col('My pipes', 11, 'money'), col('Profit', 11, 'money')],
            rows: list.map((b) => [billDay(b), party(b), String(b.custLocation || '').trim(), b.billNo || '', feet(b), totalOf(b), ...(tax ? [gst(b)] : []), Math.round(num(b.hire?.cost)), Math.round(num(b.hire?.pipeCost)), Math.round(billProfit(b))]),
            foot: ['Total', '', '', '', x.feet, total, ...(tax ? [tax] : []), x.cost, pipes, profit],
            hint: `${count(list.length, 'bill')}, ${count(x.pays.length, 'payment')}. Your prices and profit are in this file, so it has no WhatsApp button.`,
            note: `For my use only.${tax ? ' GST is not counted as profit.' : ''} The rig balance is on ${on}.${noPrice ? ` ${count(noPrice, 'bill')}: the price of my pipes is not known, so it is not taken off.` : ''}`,
            more: [{ name: 'Payments', cols: [col('Date', 10, 'date'), col('What', 26), col('Note', 28), col('Amount', 12, 'money')], rows: x.pays.map((l) => [l.date, lineText(l), l.entry?.hireNote || '', -l.amount]), foot: ['Total', '', '', x.paid] }]
        };
    }
    const start = x.start ? [[r.from, 'Balance before', 0, 0, 0, x.start]] : [];
    const [left, amount] = due(x.end);
    return {
        count: x.now.length + start.length,
        totals: [['Rig cost', inr(x.cost), ''], ['Paid', inr(x.paid), 'ok'], due(x.end)],
        head: [['Bores', String(x.bores)], ['Feet', ftText(x.feet)], ['Work', inr(x.cost)], ['Paid', inr(x.paid)], [left === 'Advance' ? 'Advance with you' : 'Balance', amount]],
        cols: [col('Date', 10, 'date'), col('What', 32), col('Feet', 9, 'num'), col('Work', 13, 'money'), col('Paid', 13, 'money'), col('Balance', 13, 'money')],
        // An empty cell, not ₹0, on the side a line does not touch.
        rows: [...start.map((s) => [s[0], s[1], '', '', '', s[5]]), ...x.now.map((l) => (l.kind === 'bill' ? [l.date, boreText(l.bill), feet(l.bill), l.amount, '', l.after] : [l.date, lineText(l, true), '', '', -l.amount, l.after]))],
        foot: ['Total', '', x.feet, x.cost, x.paid, x.end],
        hint: `${count(x.bores, 'bore')}, ${count(x.pays.length, 'payment')}. The party's price is not in this file.`,
        note: `${left === 'Advance' ? 'Advance with you' : 'Balance to pay you'} on ${on}.`
    };
}
