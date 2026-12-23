// Attendance and wages of workers (operators, helpers, labour, office staff). Nobody here signs in.
//
// One record per worker per day (kind 'attendance', migration 0017), id att_<workerId>_<date>, so two
// phones marking the same day change the same record:
//   { id, workerId, workerName, date, status, rigId, by: { id, name }, updatedAt }
//   status: present (full wage) | half (half wage) | absent (none) | holiday (none, not absent) | none (cleared)
// The wage of a day is the worker's daily wage on that day (workersMath.wageOn).
// Advances and wage payments are cash entries (cash/cashMath.js types 'advance' and 'wage' with
// workerId), so they also leave the payer's cash in hand.
//
// Balance of a worker = wages earned − advances − wages paid.
//   > 0  we owe them        < 0  they owe us (advance not yet worked off)
// Only active workers are marked (status 'left' = inactive); inactive ones keep their balance.
// Someone who moved to another rig (cloud/moved.js): a day belongs to the rig they were on that day; a manager
// who cannot see the rig before gets what was open there as one line, "Before this rig".
import { wageOn, todayYmd, workerLabel, isMonthly } from './workersMath.js';
import { seesRig } from '../../cloud/access.js';
import { unseen, rigKey, logMove } from '../../cloud/moved.js';

export const STATUSES = [
    { key: 'present', label: 'Present', share: 1 },
    { key: 'half', label: 'Half day', share: 0.5 },
    { key: 'absent', label: 'Absent', share: 0 },
    { key: 'holiday', label: 'Holiday', share: 0 }
];
const SHARE = Object.fromEntries(STATUSES.map((s) => [s.key, s.share]));
/** Part of a day's wage a mark earns. Paid by the month: holidays are paid too (owner pick A, 20 Dec 2026). */
export const shareOf = (worker, status, date) => (status === 'holiday' && isMonthly(worker, date) ? 1 : (SHARE[status] ?? 0));
export const PAY_CYCLES = [
    { key: 'daily', label: 'Daily' },
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
    { key: 'any', label: 'Any time' }
];
export const payCycleOf = (w) => (PAY_CYCLES.some((c) => c.key === w?.payCycle) ? w.payCycle : 'daily');
export const isActive = (w) => !!w && w.status !== 'left';

const ymdOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (ymd, n) => { const d = parse(ymd); d.setDate(d.getDate() + n); return ymdOf(d); };

export const attId = (workerId, ymd) => `att_${workerId}_${ymd}`;

/** The rig they worked on that day (null = office). */
export function rigOnDay(w, date) {
    for (const m of w?.rigLog || []) if (date <= m.until) return m.rigId || null;
    return w?.rigId || null;
}

/** The form gave them another rig: from today. `was` = before, `w` = after. Someone added today was never on the first one. */
export function staffMoved(was, w, now = new Date()) {
    if (!was || rigKey(was.rigId) === rigKey(w.rigId)) return w;
    const today = todayYmd(now);
    const addedToday = was.createdAt && todayYmd(new Date(was.createdAt)) === today;
    const log = addedToday && !was.rigLog?.length ? [] : logMove(was, w.rigId, addDays(today, -1));
    const { rigLog, ...rest } = w;
    return log.length ? { ...rest, rigLog: log } : rest;
}

/** What is open with someone on the rigs they are not on now: [[rig key, { bal, day }]]. att, money = their rows. */
export function awayStaff(w, att, money) {
    const by = new Map();
    const add = (x, i) => { const k = rigKey(x.rigId); if (k === rigKey(w.rigId)) return; if (!by.has(k)) by.set(k, [[], []]); by.get(k)[i].push(x); };
    for (const a of att || []) add(a, 0);
    for (const e of money || []) add(e, 1);
    const bare = { ...w, opening: null, away: null };
    return [...by].map(([k, [a, m]]) => { const l = ledger(bare, a, m, { until: '9999-12-31' }); return [k, l.balance ? { bal: l.balance, day: l.lines[0]?.date || '' } : null]; });
}

/** The record for marking a worker on a day (on the rig they were on that day). Returns { record } or { error }. */
export function markDay(worker, date, status, { by = null, now = new Date() } = {}) {
    if (!worker?.id) return { error: 'Choose the worker.' };
    if (!ymdOk(date)) return { error: 'Choose the date.' };
    if (date > todayYmd(now)) return { error: 'You cannot mark a day that has not come yet.' };
    if (status !== 'none' && !(status in SHARE)) return { error: 'Choose present, half day or absent.' };
    return {
        record: {
            id: attId(worker.id, date),
            workerId: worker.id,
            workerName: workerLabel(worker),
            date,
            status,
            rigId: rigOnDay(worker, date),
            by: by?.id ? { id: by.id, name: String(by.name || '').slice(0, 80) } : null,
            updatedAt: now.toISOString()
        }
    };
}

/** Put records into the list (same id = replaced). */
export function upsertAll(list, records) {
    const by = new Map(records.map((r) => [r.id, r]));
    const out = (list || []).map((x) => (x && by.has(x.id) ? by.get(x.id) : x));
    for (const r of records) if (!(list || []).some((x) => x && x.id === r.id)) out.push(r);
    return out;
}

/** workerId → status on a day ('none' and missing are left out). */
export function marksOn(attendance, date) {
    const m = new Map();
    for (const a of attendance || []) if (a && !a.deleted && a.date === date && a.status && a.status !== 'none') m.set(a.workerId, a.status);
    return m;
}

/** Counts and wages for one day: { present, half, absent, holiday, unmarked, wages }. */
export function daySummary(workers, attendance, date) {
    const marks = marksOn(attendance, date);
    const s = { present: 0, half: 0, absent: 0, holiday: 0, unmarked: 0, wages: 0 };
    for (const w of workers || []) {
        const st = marks.get(w.id);
        if (!st) { s.unmarked += 1; continue; }
        s[st] += 1;
        s.wages += Math.round(wageOn(w, date) * shareOf(w, st, date));
    }
    return s;
}

/** Mark everyone in the list (e.g. all present, or a holiday for all). Only active workers. */
export function markAll(workers, date, status, opts = {}) {
    const out = [];
    for (const w of workers || []) {
        if (!isActive(w)) continue;
        const r = markDay(w, date, status, opts);
        if (r.error) return { error: r.error };
        out.push(r.record);
    }
    return { records: out };
}

const moneyFor = (cash, workerId) => (cash || []).filter((e) => e && !e.deleted && e.workerId === workerId && (e.type === 'advance' || e.type === 'wage'));

/**
 * Everything about one worker up to `until`: days, wages earned, advances, wages paid, balance and the
 * lines behind them (latest first). Each line has `after` = the balance right after it (passbook,
 * owner 20 Dec 2026): < 0 advance still to work off, > 0 wages we still owe.
 * The advance they already had when added (worker.opening) counts as an advance on the joining day;
 * it never touches anyone's cash in hand.
 */
export function ledger(worker, attendance, cash, { from = '', until = todayYmd(), sees = seesRig } = {}) {
    const t = { present: 0, half: 0, absent: 0, holiday: 0, days: 0, earned: 0, advances: 0, paid: 0, moved: 0 };
    const lines = [];
    for (const a of attendance || []) {
        if (!a || !a.date || a.deleted || a.workerId !== worker?.id || !(a.status in SHARE) || a.date < from || a.date > until) continue;
        t[a.status] += 1;
        const share = shareOf(worker, a.status, a.date);
        if (a.status !== 'holiday') t.days += share;
        const amt = Math.round(wageOn(worker, a.date) * share);
        t.earned += amt;
        lines.push({ date: a.date, kind: 'day', status: a.status, amount: amt });
    }
    const op = worker?.opening;
    const opAmt = Math.round(Number(op?.amount) || 0);
    if (opAmt > 0 && op.date && op.date >= from && op.date <= until) {
        t.advances += opAmt;
        lines.push({ date: op.date, kind: 'opening', amount: opAmt });
    }
    for (const e of moneyFor(cash, worker?.id)) {
        if (e.date < from || e.date > until) continue;
        const amt = Math.round(Number(e.amount) || 0);
        if (e.type === 'advance') t.advances += amt; else t.paid += amt;
        lines.push({ date: String(e.date || ''), kind: e.type, amount: amt, entry: e }); // no date: still counted, listed last
    }
    // Came from a rig this phone cannot see: what was open there, in one line. moved > 0: we owe them, < 0: advance.
    const before = unseen(worker, sees).filter((a) => Number(a.bal));
    const movedDay = before.map((a) => String(a.day || '')).sort().pop() || '';
    const moved = before.reduce((s, a) => s + Math.round(Number(a.bal)), 0);
    if (moved && movedDay >= from && movedDay <= until) {
        t.moved = moved;
        lines.push({ date: movedDay, kind: 'moved', amount: Math.abs(moved), sign: moved > 0 ? 1 : -1 });
    }
    // Same day: the opening advance first, then the day's work, then money given that day.
    const rank = { opening: 0, moved: 0, day: 1, advance: 2, wage: 2 };
    const at = (l) => String(l.entry?.createdAt || '');
    lines.sort((a, b) => a.date.localeCompare(b.date) || rank[a.kind] - rank[b.kind] || at(a).localeCompare(at(b)));
    let run = 0;
    for (const l of lines) { run += l.kind === 'moved' ? l.sign * l.amount : l.kind === 'day' ? l.amount : -l.amount; l.after = run; }
    lines.reverse();
    return { ...t, balance: t.earned - t.advances - t.paid + t.moved, lines };
}

/**
 * Lists split by worker once, so a page with 100 people does not walk 36,000 days 100 times:
 * const of = byWorker(attendance, cash); of(w.id) → [their attendance, their cash].
 */
export function byWorker(attendance, cash) {
    const att = new Map();
    const money = new Map();
    const put = (m, id, x) => { const l = m.get(id); if (l) l.push(x); else m.set(id, [x]); };
    for (const a of attendance || []) if (a && a.workerId) put(att, a.workerId, a);
    for (const e of cash || []) if (e && e.workerId && (e.type === 'advance' || e.type === 'wage')) put(money, e.workerId, e);
    return (id) => [att.get(id) || [], money.get(id) || []];
}

/**
 * Ledger lines for the staff page (owner, 22 Dec 2026, canvas L1): days of work one after another in
 * the same week (Mon–Sun) are one line, "15 to 21 Dec · Worked 6½ days"; money keeps its own line.
 * lines = ledger().lines (latest first). A day line:
 *   { kind: 'days', from, to, days, amount, after, count: { present, half, absent, holiday } }
 */
export function groupDays(lines) {
    const out = [];
    let g = null;
    let week = '';
    for (const l of lines || []) {
        if (l.kind !== 'day') { out.push(l); g = null; continue; }
        const mon = addDays(l.date, -((parse(l.date).getDay() + 6) % 7));
        if (!g || mon !== week) {
            g = { kind: 'days', from: l.date, to: l.date, days: 0, amount: 0, after: l.after, count: { present: 0, half: 0, absent: 0, holiday: 0 } };
            week = mon;
            out.push(g);
        }
        g.from = l.date;
        g.amount += l.amount;
        g.count[l.status] += 1;
        g.days += SHARE[l.status];
    }
    return out;
}

/** "6½" for 6.5. */
export const halfDays = (d) => (Number.isInteger(d) ? String(d) : `${Math.floor(d) || ''}½`);

/** The pay period now for this worker's cycle: { start, end, label }. */
export function cycleRange(worker, cash, today = todayYmd()) {
    const cycle = payCycleOf(worker);
    if (cycle === 'daily') return { start: today, end: today, label: 'Today' };
    if (cycle === 'weekly') {
        const dow = (parse(today).getDay() + 6) % 7; // Monday = 0
        return { start: addDays(today, -dow), end: today, label: 'This week' };
    }
    if (cycle === 'monthly') return { start: `${today.slice(0, 8)}01`, end: today, label: 'This month' };
    const last = moneyFor(cash, worker?.id).filter((e) => e.type === 'wage' && e.date <= today).map((e) => e.date).sort().pop();
    return { start: last ? addDays(last, 1) : '', end: today, label: last ? 'Since last pay' : 'So far' };
}

/**
 * The line under a worker on the wages list: this period + what to pay now.
 * toPay = the whole balance when it is positive (they are owed), else 0.
 */
export function payNow(worker, attendance, cash, today = todayYmd()) {
    const all = ledger(worker, attendance, cash, { until: today });
    const range = cycleRange(worker, cash, today);
    const period = ledger(worker, attendance, cash, { from: range.start, until: range.end });
    return { range, period, balance: all.balance, toPay: Math.max(0, all.balance), owesUs: Math.max(0, -all.balance) };
}

export const fmtDays = (d) => (Number.isInteger(d) ? String(d) : d.toFixed(1));
