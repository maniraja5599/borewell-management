// Expenses month by month and year by year (owner picked A and asked for the year too, 30 Dec 2026). Pure: no DOM, no storage.
//   spanOf        a month or a year, and the same stretch before it to compare with
//   spendOf       what was spent in it, the time before, where it went, and its days or months
// A month that is still running is compared with the same days of the month before, so "more" and "less" are fair.
// The same rules as spendSummary (cashMath.js): expenses, diesel, advance and wages; stock moved between rigs is in the
// total of a rig, never in what one person spent.
import { spendSummary } from './cashMath.js';

const SPENT = new Set(['expense', 'diesel', 'advance', 'wage']);
const p2 = (n) => String(n).padStart(2, '0');
export const lastDay = (month) => { const [y, m] = month.split('-').map(Number); return new Date(y, m, 0).getDate(); };
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number); const at = y * 12 + m - 1 + n; return `${Math.floor(at / 12)}-${p2((at % 12) + 1)}`; };
const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (month) => LONG[Number(month.slice(5, 7)) - 1];
/** "2026-12" or "2026" of a day. */
export const keyOf = (view, day) => day.slice(0, view === 'year' ? 4 : 7);
export const stepKey = (view, key, n) => (view === 'year' ? String(Number(key) + n) : addMonths(key, n));
export const titleOf = (view, key) => (view === 'year' ? key : `${monthName(key)} ${key.slice(0, 4)}`);

/** { start, end, running, before: { key, start, end, till } }; till = the day the time before is counted up to ('' = all of it). */
export function spanOf(view, key, today) {
    const running = keyOf(view, today) === key;
    const prev = stepKey(view, key, -1);
    if (view === 'year') {
        const cut = running && today.slice(5) < '12-31' ? `${prev}-${today.slice(5)}` : '';
        return { start: `${key}-01-01`, end: `${key}-12-31`, running, before: { key: prev, start: `${prev}-01-01`, end: cut || `${prev}-12-31`, till: cut } };
    }
    const dd = Number(today.slice(8, 10));
    const cut = running && dd < Math.min(lastDay(key), lastDay(prev)) ? `${prev}-${p2(dd)}` : '';
    return { start: `${key}-01`, end: `${key}-${p2(lastDay(key))}`, running, before: { key: prev, start: `${prev}-01`, end: cut || `${prev}-${p2(lastDay(prev))}`, till: cut } };
}

/** What one entry puts into the total (0 = not money spent). */
export const spentBy = (e, holderId = null) => {
    if (!e || e.deleted) return 0;
    if (SPENT.has(e.type)) return !holderId || e.holderId === holderId ? Number(e.amount) || 0 : 0;
    return e.type === 'move' && !holderId ? Number(e.amount) || 0 : 0;
};
/** The group an entry is shown under in "Where it went" ('' = none). */
export const groupKey = (e) => (e?.type === 'diesel' ? 'diesel' : e?.type === 'expense' ? e.category : ['advance', 'wage'].includes(e?.type) ? 'wages' : '');

/** Total and lines of every month there is: Map('2026-12' → { amount, count }). */
export function byMonth(entries, holderId = null) {
    const out = new Map();
    for (const e of entries || []) {
        const v = spentBy(e, holderId);
        const line = SPENT.has(e?.type) && !e.deleted && (!holderId || e.holderId === holderId);
        if (!v && !line) continue;
        const k = String(e.date || '').slice(0, 7);
        if (!/^\d{4}-\d\d$/.test(k)) continue;
        const m = out.get(k) || { amount: 0, count: 0 };
        m.amount += v; if (line) m.count += 1;
        out.set(k, m);
    }
    return out;
}

/**
 * entries = those of the chosen rig. { span, sum (spendSummary), before: { ...span.before, total }, parts, top, first }
 * parts: a month → every day { key: '2026-12-01', amount }; a year → its months with something in them, latest first { key, amount, count }.
 * top = the part with the most (null = nothing spent). first = the first month or year with something, for the ‹ button.
 */
export function spendOf(entries, { view = 'month', key, today, holderId = null } = {}) {
    const span = spanOf(view, key, today);
    const sum = spendSummary(entries, { start: span.start, end: span.end, holderId });
    const before = { ...span.before, total: spendSummary(entries, { start: span.before.start, end: span.before.end, holderId }).total };
    const months = byMonth(entries, holderId);
    const keys = [...months.keys()].sort();
    let parts;
    if (view === 'year') parts = keys.filter((k) => k.startsWith(`${key}-`)).reverse().map((k) => ({ key: k, ...months.get(k) }));
    else {
        parts = Array.from({ length: lastDay(key) }, (_, i) => ({ key: `${key}-${p2(i + 1)}`, amount: 0 }));
        for (const e of entries || []) if (e && String(e.date).slice(0, 7) === key) { const d = parts[Number(e.date.slice(8, 10)) - 1]; if (d) d.amount += spentBy(e, holderId); }
    }
    const top = parts.reduce((b, x) => (x.amount > 0 && (!b || x.amount > b.amount) ? x : b), null);
    return { span, sum, before, parts, top, first: keys.length ? keyOf(view, `${keys[0]}-01`) : '' };
}
