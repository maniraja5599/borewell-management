import { describe, it, expect } from 'vitest';
import { boxes, howFar, placeOf } from '../src/admin/todayPage.js';

describe('admin Today page', () => {
    it('the town in an address', () => {
        expect(['12, Main Road, Namakkal', '2/14 Main Road, Salem - 636 001, Tamil Nadu', 'Erode 638001', '4, Bus stand\nTiruchengode\nTN 637211', 'Hosur, Pin 635109, India', '', null, '12345', 'Karur,'].map(placeOf))
            .toEqual(['Namakkal', 'Salem', 'Erode', 'Tiruchengode', 'Hosur', '', '', '', 'Karur']);
        expect(placeOf('x'.repeat(200))).toHaveLength(30);
    });
    it('how far a new person came', () => {
        expect([{ bills: 3 }, { bills: 1 }, { bills: 0, rates: true, details: true }, { details: true }, {}].map(howFar)).toEqual(['3 bills', 'made the first bill', 'rates saved, no bill yet', 'details saved, no bill yet', 'no company details yet']);
    });
    it('six boxes; a day with nothing shows the time before', () => {
        const none = { new: 0, came: 0, bills: 0, makers: 0, amount: 0, feet: 0, bores: 0, first: 0, first_new: 0 };
        const b = boxes({ span: 'month', now: none, before: { ...none, new: 3, bills: 1200, amount: 25000000, feet: 90000 } }).map((x) => x.slice(1, 4).join(' '));
        expect(b).toEqual(['New users 0 last month 3', 'Opened the app 0 last month 0', 'Bills made 0 last month 1,200', 'Bill amount ₹0 last month ₹2.5 Cr', 'Drilled 0 ft last month 90,000 ft', 'First bill ever 0 last month 0']);
    });
});
