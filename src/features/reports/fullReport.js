// "Full report": everything of the chosen dates in one file (owner, 29 Dec 2026). First month by month (day by day inside
// one month), then rig by rig, all bills, payments, who has to pay and the expenses. Pure: the lists are the ones each
// report of its own makes (reportRows.js), so two files never say different things.
import { periodRows } from '../report/monthRows.js';
import { billsReport, collectReport, expensesReport, inr, paymentsReport } from './reportRows.js';

const col = (label, w, t = 'text') => ({ label, w, t });
const list = (name, rep) => ({ name, cols: rep.cols, rows: rep.rows, foot: rep.foot, note: rep.note, pdf: true });

/**
 * ctx: { bills, pre, cash, rig (null = all), defaultRig, rigs: [{ id, name }], today, spending (may see what was spent),
 *        onRig(bill), rigName(bill), cashRig(entry), moveText }; r = { from, to }
 */
export function fullReport(ctx, r) {
    const { bills = [], pre = [], cash = [], rig = null, defaultRig = null, rigs = [], today, spending = true, onRig = () => true, rigName = null, cashRig = null, moveText } = ctx;
    const spent = spending ? cash : [];
    const span = { start: r.from, end: r.to };
    const p = periodRows({ bills, pre, cash: spent, rig, defaultRig }, span);
    const money = (x) => [x.bills, x.bores, x.feet, x.billed, x.got, ...(spending ? [x.spent, x.left] : []), x.due];
    const cols = (first) => [col(first, 16), col('Bills', 8, 'num'), col('Bores', 8, 'num'), col('Feet drilled', 11, 'num'), col('Billed', 14, 'money'), col('Received', 14, 'money'), ...(spending ? [col('Spent', 14, 'money'), col('Left', 14, 'money')] : []), col('To collect', 14, 'money')];
    const rows = [...p.rows].reverse().map((x) => [x.label, ...money(x)]); // a file reads from the first month down
    const more = [];
    if (rig === null && rigs.length > 1) {
        const each = rigs.map((g) => ({ name: g.name, t: periodRows({ bills, pre, cash: spent, rig: g.id, defaultRig }, span).total })).filter((x) => x.t.bills || x.t.got || x.t.spent);
        const rest = { ...p.total };
        for (const x of each) for (const k of Object.keys(rest)) rest[k] -= x.t[k];
        const out = each.map((x) => [x.name, ...money(x.t)]);
        if (Object.values(rest).some((v) => Math.round(v))) out.push(['Office, hired rigs', ...money(rest)]);
        more.push({ name: 'Rig by rig', cols: cols('Rig'), rows: out, foot: ['Total', ...money(p.total)], pdf: true });
    }
    const all = billsReport({ bills, onRig, rigName }, r);
    if (all.count) more.push(list('All bills', all));
    const pay = paymentsReport({ bills, onRig, rigName }, r);
    if (pay.count) more.push(list('Payments received', pay));
    const due = collectReport({ bills, onRig, rigName, today });
    if (due.count) more.push(list('To collect today', due));
    const exp = spending ? expensesReport({ cash, rig, rigName: cashRig, ...(moveText ? { moveText } : {}) }, r) : null;
    if (exp?.count) more.push({ ...exp.more[0], name: 'Expenses by type', pdf: true }, list('Expenses', exp));
    const t = p.total;
    return {
        count: p.rows.length, by: p.by, period: p, cols: cols(p.by === 'day' ? 'Day' : 'Month'), rows, foot: ['Total', ...money(t)],
        totals: [['Billed', inr(t.billed), ''], ['Received', inr(t.got), 'ok'], spending ? ['Left', inr(t.left), t.left < 0 ? 'owe' : 'ok'] : ['To collect', inr(t.due), t.due ? 'owe' : 'ok']],
        head: [['Bills', String(t.bills)], ['Billed', inr(t.billed)], ['Received', inr(t.got)], ...(spending ? [['Spent', inr(t.spent)], ['Left', inr(t.left)]] : []), ['To collect', inr(t.due)]],
        hint: `One file: ${[p.by === 'day' ? 'day by day' : 'month by month', ...more.filter((m) => m.name !== 'Expenses by type').map((m) => m.name.toLowerCase())].join(', ')}.`,
        note: `Received is the money that came in these dates, also for older bills.${spending ? ' Left = Received − Spent.' : ''} To collect is what is still open today on the bills of these dates.`,
        more
    };
}

/** Lines a PDF of this file would have. */
export const pdfLines = (rep) => rep.rows.length + (rep.more || []).filter((m) => m.pdf).reduce((n, m) => n + m.rows.length, 0);
