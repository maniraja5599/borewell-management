import { describe, it, expect } from 'vitest';
import { slidePapers, plateTail, paperSlide, alertSigs, unseenSigs, cardKey, URGENT_RE, SLIDE_DAYS } from '../src/features/reminders/headerAlerts.js';

const x = (key, days, number = 'TN45AB1234', label = key) => ({ v: { id: 'v1', number }, paper: { key, label }, days });

describe('header alerts — papers slide', () => {
    it('keeps insurance, FC, permit and road tax that are expired or due within 30 days', () => {
        const due = [x('insurance', -2), x('fc', 12), x('permit', SLIDE_DAYS), x('road_tax', 31), x('puc', 1), x('p_own', 3)];
        expect(slidePapers(due).map((d) => d.paper.key)).toEqual(['insurance', 'fc', 'permit']);
    });
    it('short number: last 4 of the plate, else the vehicle name', () => {
        expect(plateTail({ number: 'TN 45 AB 1234' })).toBe('·1234');
        expect(plateTail({ number: '' }, 'Rig lorry')).toBe('· Rig lorry');
    });
    it('one paper: name + plate, badge by days, red only when expired', () => {
        expect(paperSlide([x('insurance', -2)])).toEqual({ text: 'Insurance ·1234', badge: 'EXPIRED', tone: 'red' });
        expect(paperSlide([x('fc', 12)])).toEqual({ text: 'FC ·1234', badge: '12 DAYS', tone: 'amber' });
        expect(paperSlide([x('road_tax', 0)]).badge).toBe('TODAY');
        expect(paperSlide([x('permit', 1)]).badge).toBe('1 DAY');
    });
    it('two or more: one "N papers due" slide', () => {
        expect(paperSlide([x('insurance', -2), x('fc', 12), x('permit', 20)])).toEqual({ text: '3 papers due', badge: '1 EXPIRED', tone: 'red' });
        expect(paperSlide([x('fc', 9), x('permit', 4)])).toEqual({ text: '2 papers due', badge: '4 DAYS', tone: 'amber' });
    });
    it('nothing due → no slide', () => { expect(paperSlide([])).toBeNull(); });
});

describe('header alerts — 🔔 new reminders', () => {
    it('a card counts as new once; turning urgent makes it new again', () => {
        const a = alertSigs([{ id: 'paperDueCard', key: 'k1', urgent: false }]);
        expect(unseenSigs(a, [])).toHaveLength(1);
        expect(unseenSigs(a, a)).toHaveLength(0);
        const b = alertSigs([{ id: 'paperDueCard', key: 'k1', urgent: true }]);
        expect(unseenSigs(b, a)).toHaveLength(1);
    });
    it('card key: days counting down = same; another item = new', () => {
        const a = cardKey(['2 papers need attention', 'Insurance · Rig vehicle — expired 2 days ago', 'PUC · Rig vehicle — expired 5 days ago']);
        expect(cardKey(['2 papers need attention', 'Insurance · Rig vehicle — expired 3 days ago', 'PUC · Rig vehicle — expired 6 days ago'])).toBe(a);
        expect(cardKey(['2 papers need attention', 'Insurance · Rig vehicle — expired 3 days ago', 'FC · Support vehicle — 12 days left'])).not.toBe(a);
    });
    it('urgent words from the cards', () => {
        for (const t of ['Insurance — expired 2 days ago', 'Oil change — 120 km over', 'Past its life (104%)']) expect(URGENT_RE.test(t)).toBe(true);
        for (const t of ['FC — 9 days left', 'in 300 km', 'EMI in 4 days']) expect(URGENT_RE.test(t)).toBe(false);
    });
});
