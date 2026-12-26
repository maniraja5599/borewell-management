// What the owner pays for: one charge per rig (a rig with all its vehicles = one unit, 12 Dec 2026).
// Counted = every rig that is not archived; an ended rig is still counted until it is renewed or archived.
// Pure helpers: Menu → "Your plan" card (planCard.js) and Rigs & vehicles use the same status text.
import { EARLY_ACCESS, isEarlyAccess } from '../../config/plans.js';

const daysText = (n) => `${n} day${n === 1 ? '' : 's'}`;

/** End of the free time for early users: every rig that works now is free till then. */
export const EARLY_END = Date.parse(`${EARLY_ACCESS.freeUntil}T23:59:59+05:30`);
/** When a rig's plan ends (ms), 0 when not known: the later of its free time and its paid / earned time. */
export const rigTill = (rig, now = Date.now()) => Math.max(Date.parse(rig?.trial_ends_at || '') || 0, Date.parse(rig?.paid_until || '') || 0, rig?.active && isEarlyAccess(now) ? EARLY_END : 0);
/** Whole days left, today counted; 0 = ended. */
export const planDays = (rig, now = Date.now()) => (rig?.active === false ? 0 : Math.max(0, Math.ceil((rigTill(rig, now) - now) / 864e5)));
/** "20 Apr 2027", or "20 Apr" (year false). */
export const dayLabel = (t, year = true) => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'Asia/Kolkata' }).replace('Sept', 'Sep'); };

/** Status of one rig: { key: archived|ended|free|trial|paid, pill, line, cls } (cls = tt-pill is-*). */
export function rigPlanStatus(rig, now = Date.now()) {
    if (rig?.archived) return { key: 'archived', pill: 'Hidden', line: 'Hidden', cls: 'muted' };
    if (!rig?.active) return { key: 'ended', pill: 'Ended', line: 'Ended · renew to use everything again', cls: 'bad' };
    // Days from a friend or a coupon are kept in paid_until too: "Plan", not "Paid" (22 Dec 2026).
    const paid = Date.parse(rig.paid_until || '') > Date.parse(rig.trial_ends_at || '');
    const days = planDays(rig, now);
    if (isEarlyAccess(now)) return { key: 'free', pill: 'Free', line: `Free · ${daysText(days)} left`, cls: 'ok' };
    const word = paid ? 'Plan' : 'Free trial';
    return { key: paid ? 'paid' : 'trial', pill: `${word} · ${daysText(days)}`, line: `${word} · ${daysText(days)} left`, cls: days <= 7 ? 'warn' : 'ok' };
}

/**
 * The plan of a company: { count, rows: [{ rig, status, vehicles, number }], archived, ended }.
 * vehicles = vehicle records (features/units); set-up records (unit: true) and deleted ones are not counted.
 */
export function planSummary(rigs = [], vehicles = [], now = Date.now()) {
    const list = (rigs || []).filter((r) => r && r.id);
    const counted = list.filter((r) => !r.archived);
    const rows = counted.map((rig) => {
        const vs = (vehicles || []).filter((v) => v && !v.unit && !v.deleted && v.rigId === rig.id);
        const number = vs.find((v) => v.type === 'rig')?.number || '';
        return { rig, status: rigPlanStatus(rig, now), vehicles: vs.length, number };
    });
    return { count: counted.length, rows, archived: list.filter((r) => r.archived), ended: rows.filter((x) => x.status.key === 'ended') };
}
