import { describe, it, expect } from 'vitest';
import { against, boxes, howFar, inSpan, placeOf } from '../src/admin/todayPage.js';
import { TOPICS, barList, chittuLines, topicOf } from '../src/admin/chittuPage.js';
import { plainError, splitClosed, whereText } from '../src/admin/errorsPage.js';
import { ASKABLE } from '../src/features/ask/askAnswers.js';
import { MINE } from '../src/features/mywork/myAsk.js';
import { svg3d } from '../src/ui/icons3d.js';

describe('admin Today page', () => {
    it('the town in an address', () => {
        expect(['12, Main Road, Namakkal', '2/14 Main Road, Salem - 636 001, Tamil Nadu', 'Erode 638001', '4, Bus stand\nTiruchengode\nTN 637211', 'Hosur, Pin 635109, India', '', null, '12345', 'Karur,'].map(placeOf))
            .toEqual(['Namakkal', 'Salem', 'Erode', 'Tiruchengode', 'Hosur', '', '', '', 'Karur']);
        expect(placeOf('x'.repeat(200))).toHaveLength(30);
    });
    it('how far a new person came', () => {
        expect([{ bills: 3 }, { bills: 1 }, { bills: 0, rates: true, details: true }, { details: true }, {}].map(howFar)).toEqual(['3 bills', 'made the first bill', 'rates saved, no bill yet', 'details saved, no bill yet', 'no company details yet']);
    });
    it('four boxes; a day with nothing shows the time before', () => {
        const none = { new: 0, came: 0, bills: 0, makers: 0, amount: 0, feet: 0, bores: 0, first: 0, first_new: 0 };
        const b = boxes({ span: 'month', now: none, before: { ...none, new: 3, bills: 1200, amount: 25000000, feet: 90000 } }).map((x) => x.slice(1, 4).join(' '));
        expect(b).toEqual(['Opened the app 0 last month 0', 'Bills made 0 last month 1,200', 'Bill amount ₹0 last month ₹2.5 Cr', 'Drilled 0 ft last month 90,000 ft']);
    });
    it('new users against the time before; which of the 14 bars are white', () => {
        const say = (a, b, span = 'today') => against({ span, now: { new: a }, before: { new: b } });
        expect([say(32, 25), say(3, 6), say(4, 4), say(1, 0, 'week')]).toEqual(['7 more than yesterday', '3 less than yesterday', 'the same as yesterday', '1 more than 7 days before']);
        const on = (span) => Array.from({ length: 14 }, (_, i) => (inSpan(span, i) ? 1 : 0)).join('');
        expect(['today', 'yesterday', 'week', 'month'].map(on)).toEqual(['00000000000001', '00000000000010', '00000001111111', '11111111111111']);
    });
});

describe('admin Chittu page', () => {
    it('every subject Chittu knows has a name and a picture', () => {
        for (const id of [...Object.keys(ASKABLE), ...Object.keys(MINE).map((k) => `my${k}`)]) expect(TOPICS[id], id).toBeTruthy();
        for (const [id, [, art]] of Object.entries(TOPICS)) expect(svg3d(art, 20), id).toMatch(/<svg/);
        expect(topicOf('zzz')[0]).toBe('Something else');
    });
    it('the card on Today, and the bars', () => {
        expect(chittuLines({ people: 1, n: 1, voice: 0, miss: 0 })).toEqual(['1 person asked Chittu', '1 question, 0 by voice', '']);
        expect(chittuLines({ people: 0 })[0]).toBe('Nobody asked Chittu');
        expect(barList([{ id: 'due', n: 200 }, { id: 'gst', n: 1 }]).map((x) => x.pct)).toEqual([100, 3]);
    });
});

describe('App errors in plain words', () => {
    it('what they saw, and where', () => {
        expect(['Screen was stuck for 3 to 8 seconds', 'Popup: the page shows bright beside it', 'save QuotaExceededError', 'TypeError: x is undefined', 'start Money Cannot read', null].map((m) => plainError(m)[1]))
            .toEqual(['The screen stood still for 3 to 8 seconds', 'The page behind a popup was bright', 'The phone had no space to save', 'Something in the app broke', 'The Money part did not start', 'Something in the app broke']);
        expect(whereText({ page: 'history', place: 'main.js:1:2 after BUTTON#pdfBtn.onclick' })).toBe('After a tap on pdfBtn, on Bills'); expect(whereText({})).toBe('While opening the app');
    });
    it('fixed = somebody still has the old version; closed = everybody has the new one, or it is not known', () => {
        const { fixed, done } = splitClosed([{ sig: 'a' }, { sig: 'b' }, { sig: 'c' }], [{ sig: 'a', people: 5, have: 3 }, { sig: 'b', people: 2, have: 2 }]);
        expect([fixed.map((x) => x.sig), done.map((x) => x.sig)]).toEqual([['a'], ['b', 'c']]);
        expect(splitClosed([{ sig: 'a' }], null).done).toHaveLength(1);
    });
});
