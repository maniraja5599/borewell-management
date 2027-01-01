import { describe, it, expect } from 'vitest';
import { caughtOf, cleanMessage, placeOf, addError, afterSent, seenAgo } from '../src/cloud/errorLog.js';
import { errorText, exactTime, pageName, isNew, roomWords } from '../src/admin/errorsPage.js';

describe('app errors: nothing a person typed leaves the phone', () => {
    it('names, numbers, amounts, mails and Tamil are taken out; the error stays readable', () => {
        expect(cleanMessage("Cannot read properties of undefined (reading 'payments')")).toBe('Cannot read properties of undefined (reading payments)');
        for (const [raw, gone] of [
            [`Unexpected token 'R', "Ravi Kumar 9842700001" is not valid JSON`, /Ravi|98427/], ['Bad row முருகன் 45', /[^\x20-\x7E…]/], ['no bill for a.b@gmail.com', /gmail/],
            ['total ₹1,40,000 wrong', /40,000/], ['call 98427 00001 now', /98427/], ['Unterminated "Selvi Traders', /Selvi/], ['x https://drillrig.in/?join=ABC', /ABC/]
        ]) expect(cleanMessage(raw), raw).not.toMatch(gone);
        expect(cleanMessage('x'.repeat(900)).length).toBe(200);
        expect(cleanMessage(null)).toBe('');
    });
    it('the place is the first line in our own files, Chrome and iPhone', () => {
        const o = 'https://drillrig.in';
        expect(placeOf(`TypeError: x\n    at y (https://unpkg.com/lucide.js:1:2)\n    at a.b (${o}/assets/main-p9ux88Y2.js:1:2345)`, o)).toBe('main-p9ux88Y2.js:1:2345');
        expect(placeOf(`y@${o}/assets/main-p9ux88Y2.js:1:77`, o)).toBe('main-p9ux88Y2.js:1:77');
        expect(placeOf(undefined)).toBe('');
    });
    it('the same error is counted, 10 different at most, sent ones go and new counts stay', () => {
        let w = addError(addError(null, { message: 'a', place: 'p' }), { message: 'a', place: 'p' });
        expect(w).toEqual([{ message: 'a', place: 'p', times: 2 }]);
        const sent = w;
        w = addError(w, { message: 'a', place: 'p' });
        expect(afterSent(w, sent)).toEqual([{ message: 'a', place: 'p', times: 1 }]);
        expect(afterSent(sent, sent)).toEqual([]);
        for (let i = 0; i < 50; i += 1) w = addError(w, { message: `m${i}`, place: '' });
        expect(w).toHaveLength(10);
    });
    it('every moment is kept, five at most; sent ones go, a new one stays', () => {
        const e = (t) => ({ message: 'a', place: '', seen: [{ t, p: 'bill', b: 'saveBtn', s: 2 }] });
        let w = []; for (let i = 1; i <= 7; i += 1) w = addError(w, e(i * 1000));
        expect([w[0].times, w[0].seen.map((q) => q.t)]).toEqual([7, [3000, 4000, 5000, 6000, 7000]]);
        expect(afterSent(addError(w, e(9000)), w)[0]).toMatchObject({ times: 1, seen: [{ t: 9000 }] });
        expect(seenAgo(w[0].seen, 67000).at(-1)).toEqual({ ago: 60, p: 'bill', b: 'saveBtn', s: 2 });
        expect([seenAgo([{ t: 9e9 }], 5)[0], seenAgo(null, 5)]).toEqual([{ ago: 0, p: '' }, []]); // the clock was changed
    });
    it('caught and only written to the browser: the part and the error; not what is told already', () => {
        const e = new TypeError('x is not a function');
        expect(caughtOf(['[pnl]', e])).toEqual({ err: e, where: 'caught pnl:' });
        expect(caughtOf([e]).where).toBe('caught app:');
        const server = Object.assign(new Error('no'), { code: 'P0001' }); const auth = new Error('Invalid Refresh Token'); auth.name = 'AuthApiError';
        for (const a of [['[sync] refused', { a: 1 }], ['only words'], [], ['x', server], ['x', auth], ['x', null]]) expect(caughtOf(a)).toBe(null);
        expect(caughtOf(['save', new DOMException('full', 'QuotaExceededError')]).where).toBe('caught save:'); // the phone's space is full
        expect(caughtOf(['x', new DOMException('stop', 'AbortError')])).toBe(null);
    });
    it('the exact time in India, and the room on the server', () => {
        const now = Date.parse('2027-01-01T06:00:00Z'); const n = (t) => t.replace(/\s+/g, ' ').toLowerCase();
        expect(n(exactTime('2027-01-01T05:08:15Z', now))).toBe('today, 10:38:15 am');
        expect(n(exactTime('2026-12-31T16:38:15Z', now))).toBe('yesterday, 10:08:15 pm');
        expect(n(exactTime('2026-12-25T19:00:00Z', now, true))).toBe('26 dec, 12:30 am');
        expect(exactTime(null)).toBe('Not known');
        expect(roomWords({ errors: 180224, all: 65011712 })).toBe('This list takes 176 KB on our server. All together: 62 MB of 500 MB.'); expect(roomWords(null)).toBe('');
    });
    it('admin words', () => {
        const x = { message: 'boom', page: 'history', people: 1, times: 3, os: ['android'], version: '2.111.0', first_at: '2026-12-23T00:00:00Z', last_at: '2026-12-23T00:00:00Z' };
        expect(errorText(x)).toMatch(/Page: Bills[\s\S]*1 person, 3 times/);
        expect(pageName('')).toBe('Opening the app');
        expect(isNew(x, Date.parse('2026-12-24T00:00:00Z'))).toBe(true);
        expect(isNew(x, Date.parse('2026-12-28T00:00:00Z'))).toBe(false);
    });
});
