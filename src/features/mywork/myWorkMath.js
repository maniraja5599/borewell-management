// "My work" (owner, 25 Dec 2026, canvas board 22): the sums behind a staff person's own page. Pure.
// The same maths as the owner's phone (attendanceMath.ledger), so both always see the same numbers.
import { addDays, ledger } from '../workers/attendanceMath.js';

export const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 24);

/** The phone's pages after opening one: the same person at the same business is replaced, not added. */
export const keepPage = (list, page) => [page, ...(list || []).filter((p) => p && p.key !== page.key && !(p.who === page.who && p.name === page.name && p.company === page.company))].slice(0, 6);

const rows = (d) => [
    (d.marks || []).map(([date, status]) => ({ workerId: d.worker.id, date, status })),
    (d.cash || []).map((c) => ({ ...c, workerId: d.worker.id }))
];

/** The first month with anything in it ("2026-10"). */
export function firstMonth(d, today) {
    const days = [d.worker?.joinedOn, d.marks?.[0]?.[0], d.cash?.[0]?.date].filter((x) => /^\d{4}-\d\d-\d\d$/.test(x || '') && x <= today);
    return (days.sort()[0] || today).slice(0, 7);
}

/**
 * From one day to another: { marks: Map(day → status), count, days, salary, given, advances, paid, before, balance, money: [{ type, amount, date, paidBy }] }.
 * before = what was open when it began; balance = before + salary − given (> 0 to get, < 0 advance left).
 */
export function spanOf(d, from, to, today) {
    const [att, cash] = rows(d);
    const all = { sees: () => true };
    const end = to < today ? to : today;
    const m = ledger(d.worker, att, cash, { ...all, from, until: end });
    const was = ledger(d.worker, att, cash, { ...all, until: addDays(from, -1) });
    return {
        marks: new Map((d.marks || []).filter(([day]) => day >= from && day <= to).map(([day, s]) => [day, s])),
        count: { present: m.present, half: m.half, absent: m.absent, holiday: m.holiday },
        days: m.days, salary: m.earned, given: m.advances + m.paid, advances: m.advances, paid: m.paid, before: was.balance, balance: was.balance + m.earned - m.advances - m.paid,
        money: m.lines.filter((l) => l.kind !== 'day').map((l) => ({ type: l.kind, amount: l.amount, date: l.date, paidBy: l.entry?.paidBy || '' }))
    };
}
/** One month of it ("2026-12"). */
export const monthOf = (d, ym, today) => spanOf(d, `${ym}-01`, `${ym}-31`, today);

/** What a person can say about today and yesterday: [{ day, state: 'ask'|'new'|'no'|'marked', status }]. */
export function sayDays(d, today) {
    const marked = new Map((d.marks || []).map(([day, s]) => [day, s]));
    const said = new Map((d.said || []).map(([day, status, state]) => [day, { status, state }]));
    return [today, addDays(today, -1)].filter((day) => day === today || !d.worker?.joinedOn || day >= d.worker.joinedOn).map((day) => {
        if (marked.has(day)) return { day, state: 'marked', status: marked.get(day) };
        const s = said.get(day);
        return s ? { day, state: s.state === 'no' ? 'no' : 'new', status: s.status } : { day, state: 'ask', status: '' };
    });
}
