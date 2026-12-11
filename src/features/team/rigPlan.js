// What the owner pays for: one charge per rig (a rig with all its vehicles = one unit, 12 Dec 2026).
// Counted = every rig that is not archived; an ended rig is still counted until it is renewed or archived.
// Pure helpers: Menu → "Your plan" card (planCard.js) and Team & Rigs use the same status text.
import { rigDaysLeft } from '../../cloud/access.js';
import { isEarlyAccess, earlyAccessDaysLeft } from '../../config/plans.js';

const daysText = (n) => `${n} day${n === 1 ? '' : 's'}`;

/** Status of one rig: { key: archived|ended|free|trial|paid, pill, line, cls } (cls = tt-pill is-*). */
export function rigPlanStatus(rig, now = Date.now()) {
    if (rig?.archived) return { key: 'archived', pill: 'Archived', line: 'Archived', cls: 'muted' };
    if (!rig?.active) return { key: 'ended', pill: 'Ended', line: 'Ended · renew to keep billing', cls: 'bad' };
    const paid = Date.parse(rig.paid_until || '') > Date.parse(rig.trial_ends_at || '');
    if (!paid && isEarlyAccess(now)) return { key: 'free', pill: 'Free', line: `Free · ${daysText(earlyAccessDaysLeft(now))} left`, cls: 'ok' };
    const days = rigDaysLeft(rig, now);
    const word = paid ? 'Paid' : 'Free trial';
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
