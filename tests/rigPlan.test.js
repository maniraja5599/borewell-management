// Menu → "Your plan": one charge per rig (12 Dec 2026). Count = rigs not archived; ended ones still counted.
import { describe, it, expect } from 'vitest';
import { dayLabel, planSummary, rigPlanStatus, rigTill } from '../src/features/team/rigPlan.js';

const DAY = 864e5;
const NOW_EA = Date.parse('2026-12-12T10:00:00+05:30'); // Free Early Access (till 31 Mar 2027)
const LATER = Date.parse('2027-04-12T10:00:00+05:30');
const iso = (t) => new Date(t).toISOString();
const rig = (id, extra = {}) => ({ id, name: `Rig ${id}`, active: true, archived: false, trial_ends_at: iso(Date.parse('2027-03-31T23:59:59+05:30')), paid_until: null, ...extra });

describe('rigPlanStatus', () => {
    it('free during Early Access, ended, archived', () => {
        expect(rigPlanStatus(rig('1'), NOW_EA)).toMatchObject({ key: 'free', pill: 'Free', cls: 'ok', line: 'Free · 110 days left' });
        expect(rigPlanStatus(rig('1', { active: false }), NOW_EA)).toMatchObject({ key: 'ended', pill: 'Ended', cls: 'bad' });
        expect(rigPlanStatus(rig('1', { archived: true, active: false }), NOW_EA).key).toBe('archived');
    });
    it('days earned from a friend show already in the free time', () => {
        const r = rig('1', { paid_until: iso(Date.parse('2027-04-20T23:59:59+05:30')) });
        expect(rigPlanStatus(r, NOW_EA).line).toBe('Free · 130 days left');
        expect(dayLabel(rigTill(r))).toBe('20 Apr 2027');
    });
    it('after Early Access: paid days left, warn in the last week, "1 day"', () => {
        expect(rigPlanStatus(rig('1', { paid_until: iso(LATER + 18 * DAY) }), LATER)).toMatchObject({ key: 'paid', pill: 'Plan · 18 days', cls: 'ok' });
        expect(rigPlanStatus(rig('1', { paid_until: iso(LATER + 5 * DAY) }), LATER).cls).toBe('warn');
        expect(rigPlanStatus(rig('1', { paid_until: iso(LATER + DAY - 1000) }), LATER).pill).toBe('Plan · 1 day');
        expect(rigPlanStatus(rig('1', { trial_ends_at: iso(LATER + 20 * DAY) }), LATER).pill).toBe('Free trial · 20 days');
    });
});

describe('planSummary', () => {
    const vehicles = [
        { id: 'a', rigId: '1', type: 'rig', number: 'TN 45 AB 1234' }, { id: 'b', rigId: '1', type: 'bike' },
        { id: 'c', rigId: '1', type: 'support', deleted: true }, { id: 'u', rigId: '1', unit: true },
        { id: 'd', rigId: '2', type: 'compressor' }, { id: 'e', rigId: '3', type: 'rig' }
    ];
    it('counts rigs not archived; vehicles per rig without set-up / deleted records', () => {
        const p = planSummary([rig('1'), rig('2', { active: false }), rig('3', { archived: true })], vehicles, NOW_EA);
        expect(p.count).toBe(2);
        expect(p.rows.map((x) => [x.rig.id, x.vehicles, x.number, x.status.key])).toEqual([['1', 2, 'TN 45 AB 1234', 'free'], ['2', 1, '', 'ended']]);
        expect(p.ended.map((x) => x.rig.id)).toEqual(['2']);
        expect(p.archived.map((r) => r.id)).toEqual(['3']);
    });
    it('nothing from the server yet', () => {
        expect(planSummary(null, null, NOW_EA)).toMatchObject({ count: 0, rows: [], archived: [], ended: [] });
    });
});
