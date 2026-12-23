import { describe, it, expect } from 'vitest';
import { cleanMessage, placeOf, addError, afterSent } from '../src/cloud/errorLog.js';
import { errorText, pageName, isNew } from '../src/admin/errorsPage.js';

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
    it('admin words', () => {
        const x = { message: 'boom', page: 'history', people: 1, times: 3, os: ['android'], version: '2.111.0', first_at: '2026-12-23T00:00:00Z', last_at: '2026-12-23T00:00:00Z' };
        expect(errorText(x)).toMatch(/Page: Bills[\s\S]*1 person, 3 times/);
        expect(pageName('')).toBe('Opening the app');
        expect(isNew(x, Date.parse('2026-12-24T00:00:00Z'))).toBe(true);
        expect(isNew(x, Date.parse('2026-12-28T00:00:00Z'))).toBe(false);
    });
});
