// "Start" on Home: which bores get the line.
import { describe, expect, it } from 'vitest';
import { startsOf } from '../src/features/bookings/boreStart.js';

const bk = (id, date, more = {}) => ({ id, date, rigId: 'r1', ...more });
const g = (day, ...list) => ({ day, late: day < '2027-01-10', list });
const ids = (groups) => [...startsOf(groups, '2027-01-10')];

describe('startsOf', () => {
    it('an old booking nobody cleared away does not take the Start of today', () => {
        expect(ids([g('2027-01-02', bk('old', '2027-01-02')), g('2027-01-05', bk('old2', '2027-01-05')), g('2027-01-10', bk('now', '2027-01-10'), bk('later', '2027-01-10'))])).toEqual(['old', 'now']);
    });
    it('tomorrow has no Start; a started one always has its line', () => {
        expect(ids([g('2027-01-11', bk('t', '2027-01-11'), bk('s', '2027-01-11', { startedAt: '2027-01-10T04:00:00Z' }))])).toEqual(['s']);
    });
});
