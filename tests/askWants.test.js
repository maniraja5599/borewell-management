// Chittu does it: what is an order, what is a question. The real questions of the training must never do anything.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { learn } from '../src/features/ask/askMath.js';
import { IDS_MORE, PACK_MORE } from '../src/features/ask/askModelMore.js';
import { fillIn, wantOf, wantsOf } from '../src/features/ask/askWants.js';
import { rateChange } from '../src/features/ask/askRates.js';
import { smallCard } from '../src/core/boreSize.js';
import { nameList } from '../src/features/cash/expenseNames.js';
import { know as K } from '../scripts/ask-know.mjs';

const know = { ...K, people: [...K.people, { id: 'm1', kind: 'cash', name: 'Suresh' }], names: nameList({ today: K.today }) };
beforeAll(() => learn(IDS_MORE, PACK_MORE, true));
/** Only what matters: rig and people by name, empty things left out. */
const short = (w) => { if (!w) return null; const { lang, rig, person, people, name, note, ask, ...x } = w; for (const k in x) if (x[k] === '' || x[k] === 0 || x[k] === false || x[k] === null) delete x[k]; return { ...x, ...(rig ? { rig: rig.name } : {}), ...(person ? { person: person.name } : {}), ...(people?.length ? { people: people.map((p) => p.name) } : {}), ...(name ? { name: name.key || name } : {}) }; };
const says = (q) => short(wantOf(q, know));

describe('what is told to do', () => {
    it('expenses in six languages', () => {
        const food = { do: 'expense', name: 'food', amount: 800 };
        for (const q of ['800 lunch', 'lunch 800', 'lunch ku 800 podu', 'சாப்பாடு 800 போடு', 'खाना 800 लिखो', 'ಊಟ 800 ಬರೆಯಿರಿ', 'భోజనం 800 రాయండి', 'ഊണ് 800 എഴുതൂ']) expect([q, says(q)]).toEqual([q, food]);
        expect(says('800 lunch for Rig 1')).toEqual({ ...food, rig: 'Rig 1' });
        expect(says('500 puncture rig 2 yesterday gpay')).toEqual({ do: 'expense', name: 'puncture', amount: 500, rig: 'Rig 2', day: '2026-12-28', way: 'upi' });
        expect(says('2 aayiram spares ku kuduthen')).toEqual({ do: 'expense', name: 'spares', amount: 2000 });
        expect(says('add 500')).toEqual({ do: 'expense', amount: 500, need: 'what' });
        expect(says('add tea')).toEqual({ do: 'expense', name: 'tea', need: 'amount' });
    });
    it('several in one sentence, the rig said once is for all', () => {
        expect(wantsOf('800 lunch, 200 tea and 500 puncture for Rig 1', know).map(short)).toEqual([['food', 800], ['tea', 200], ['puncture', 500]].map(([name, amount]) => ({ do: 'expense', name, amount, rig: 'Rig 1' })));
        expect(wantsOf('tea 1,200', know).map(short)).toEqual([{ do: 'expense', name: 'tea', amount: 1200 }]);
    });
    it('diesel, staff money, cash, payments', () => {
        expect(says('50 litre diesel rig 1 ku 4750')).toEqual({ do: 'diesel', litres: 50, amount: 4750, rig: 'Rig 1' });
        expect(says('diesel 50 litres at 95')).toEqual({ do: 'diesel', litres: 50, rate: 95 });
        expect(says('Selvam ku 500 advance kuduthen')).toEqual({ do: 'staffmoney', person: 'Selvam', amount: 500, type: 'advance' });
        expect(says('Selvam salary 10000 paid')).toEqual({ do: 'staffmoney', person: 'Selvam', amount: 10000, type: 'wage' });
        expect(says('gave Suresh 5000 cash')).toEqual({ do: 'givecash', person: 'Suresh', amount: 5000 });
        expect(says('20 pipes 7 inch 45000 from Sri Pipes')).toMatchObject({ do: 'pipes', count: 20, cost: 45000 });
        expect([says('pay 5000 to Ravi by gpay')?.do, wantOf('Murugan ku 500 kuduthen', know)]).toEqual(['never', null]);
        expect(says('Murugan 20000 kuduthar gpay')).toEqual({ do: 'payment', person: 'Murugan', amount: 20000, way: 'upi' });
    });
    it('rates', () => {
        const base = (value, x = {}) => ({ do: 'rate', what: 'base', value, ...x });
        for (const q of ['change rate to 95', 'rate 95 ah maathu', 'ரேட் 95 ஆ மாத்து', 'रेट 95 करो', 'ದರ 95 ಮಾಡು', 'రేటు 95 మార్చు', 'നിരക്ക് 95 ആക്കൂ']) expect([q, says(q)]).toEqual([q, base(95)]);
        expect(says('Make 6.5 inch rate 95')).toEqual(base(95, { size: '6.5' }));
        expect(says('increase 6.5 rate by 5')).toEqual(base(5, { size: '6.5', by: 1 }));
        expect(says('700 to 800 feet rate 150')).toEqual({ do: 'rate', what: 'slab', from: 700, value: 150 });
        expect(says('change 7 inch casing rate to 420')).toEqual({ do: 'rate', what: 'pvc7Rate', value: 420 });
    });
    it('hammer feet on every bill', () => {
        const on = { do: 'rate', what: 'hammerOnBill', value: 1 };
        for (const q of ['add hammer feet to every bill', 'hammer feet ellaa bill layum serthu', 'grace feet on for all bills', 'ஹேமர் அடி எல்லா பில்லயும் சேர்த்து போடு']) expect([q, says(q)]).toEqual([q, expect.objectContaining(on)]);
        expect(says('add 5 ft hammer to every bill')).toMatchObject({ ...on, ft: 5 });
        expect(wantOf('hammer feet on bill off', know)).toMatchObject({ ...on, value: 0 });
        for (const q of ['how to add hammer feet to every bill', 'hammer feet in bill epdi?', 'hammer bought 45000']) expect([q, wantOf(q, know)?.what]).toEqual([q, undefined]);
        const card = { rates: { slabBufferFt: 5, baseDrillingRate: 90 } };
        expect(rateChange(card, on)).toMatchObject({ was: 'Off', now: '5 ft', rates: { hammerOnBill: true, slabBufferFt: 5 } });
        expect(rateChange({ rates: { ...card.rates, hammerOnBill: true } }, { ...on, value: 0 }).rates).toEqual(card.rates);
        expect(rateChange({ rates: { ...card.rates, hammerOnBill: true } }, on)).toMatchObject({ same: true, was: '5 ft' });
        expect(rateChange({ rates: { ...card.rates, slabBufferFt: 0 } }, { ...on, ft: 6 })).toMatchObject({ was: 'Off', now: '6 ft' });
    });
    it('reminders, attendance, looks', () => {
        for (const q of ['Remind me at 7 in the morning', 'காலைல 7 மணிக்கு ஞாபகப்படுத்து', 'सुबह 7 बजे याद दिलाओ']) expect([q, says(q)]).toEqual([q, { do: 'remind', kind: 'phone', h: 7 }]);
        expect(says('remind me at 7')).toEqual({ do: 'remind', kind: 'phone', two: [7, 19] });
        expect(says('attendance reminder at 6 pm')).toEqual({ do: 'remind', kind: 'attend', h: 18 });
        expect(says('stop reminders')).toEqual({ do: 'remind', kind: 'phone', off: true });
        expect(says('Selvam innaiku varala')).toEqual({ do: 'attend', people: ['Selvam'], status: 'absent', day: '2026-12-29' });
        expect(says('mark all present')).toEqual({ do: 'attend', all: true, status: 'present', day: '2026-12-29' });
        expect(says('bill color blue ah maathu')).toEqual({ do: 'look', color: 'blue' });
        expect(says('rig 1 colour orange')).toEqual({ do: 'rigcolor', rig: 'Rig 1', color: 'orange' });
        expect(says('rig 2 name change to Bahubali')).toEqual({ do: 'rigname', rig: 'Rig 2', to: 'Bahubali' });
        expect(says('alert me when staff spend above 5000')).toEqual({ do: 'spentfrom', n: 5000 });
    });
    it('GST on is an order, GST on a day is a question', () => {
        for (const q of ['gst on pannu', 'turn on gst', 'gst on', 'switch off gst']) expect([q, says(q)?.page]).toEqual([q, 'gst']);
        for (const q of ['gst on friday', 'gst amount on 15 december', 'gst on 20/12/2026']) expect([q, wantOf(q, know)]).toEqual([q, null]);
    });
    it('never', () => {
        expect([says('delete all bills'), says('change bill amount to 50000'), says('send bill to Murugan on whatsapp')].map((x) => x.what)).toEqual(['delete', 'bill', 'send']);
    });
    it('undo and the idea', () => {
        expect([says('undo').do, says('idea').do, says('any idea to save money').do, says('innaiku idea sollu').do]).toEqual(['undo', 'idea', 'idea', 'idea']);
    });
    it('what it asked back is filled in', () => {
        expect(fillIn({ do: 'expense', need: 'amount' }, '800', know)).toEqual({ do: 'expense', amount: 800 });
        expect(fillIn({ do: 'expense', amount: 500, need: 'what' }, 'tea', know)?.name.key).toBe('tea');
        expect(fillIn({ do: 'remind', need: 'time' }, '7 pm', know)).toEqual({ do: 'remind', h: 19 });
        expect(fillIn({ do: 'diesel', amount: 5000, need: 'drate' }, '95.5', know)).toEqual({ do: 'diesel', amount: 5000, rate: 95.5 });
        expect(fillIn({ do: 'expense', need: 'amount' }, 'who has to pay me', know)).toBe(null);
    });
});

describe('a question never does anything', () => {
    it('short ones', () => { for (const q of ['who paid 5000', 'rig 1 diesel', 'diesel evlo', 'Selvam advance', 'lunch', 'Murugan 20000', '5000', 'how to change the rate', 'food this month', 'dues above 5000', 'rate for 700 feet', 'did Selvam come today', 'pipe 20 iruka', 'Ravi Kumar ku 500 tharanum']) expect([q, wantsOf(q, know)]).toEqual([q, []]); });
    it('all 4,876 questions of the training', () => {
        const bad = []; let n = 0;
        for (const f of ['ask-questions.tsv', 'ask-questions-more.tsv']) for (const l of readFileSync(new URL(`../scripts/${f}`, import.meta.url), 'utf8').split(/\r?\n/)) { const q = l.split('\t')[2]; if (!q) continue; n++; if (wantsOf(q, know).length) bad.push(q); }
        expect(n).toBeGreaterThan(4800); expect(bad).toEqual([]);
    }, 60000);
});

describe('a new rate', () => {
    const card = { id: 'a', rates: { baseDrillingRate: 90, pvc7Rate: 400, boreBataRate: 2000, slabRates: [{ span: 300, rate: 90 }, { span: 100, rate: 100 }, { span: 100, rate: 115 }] } };
    it('the first one moves the later ones by the same steps', () => {
        const x = rateChange(card, { what: 'base', value: 95 });
        expect([x.label, x.was, x.now, x.rates.baseDrillingRate, x.rates.slabRates.map((s) => s.rate)]).toEqual(['6.5 inch, first 300 ft', 90, 95, 95, [95, 105, 120]]);
        expect(card.rates.slabRates.map((s) => s.rate)).toEqual([90, 100, 115]); // the card itself is not touched
    });
    it('a later one moves alone', () => { const x = rateChange(card, { what: 'slab', from: 300, value: 110 }); expect([x.label, x.rates.slabRates.map((s) => s.rate)]).toEqual(['6.5 inch, 301 to 400 ft', [90, 110, 115]]); });
    it('by so much, the same, too much, too deep', () => {
        expect(rateChange(card, { what: 'pvc7Rate', value: 20, by: 1 }).now).toBe(420); expect(rateChange(card, { what: 'pvc7Rate', value: 20, by: -1 }).now).toBe(380);
        expect(rateChange(card, { what: 'base', value: 90 }).same).toBe(true); expect(rateChange(card, { what: 'base', value: 95000 }).error).toMatch(/between/); expect(rateChange(card, { what: 'slab', from: 900, value: 300 }).error).toMatch(/500 ft/);
        expect(rateChange(smallCard({}), { what: 'base', value: 140 }).label).toBe('4.75 inch, first 200 ft');
    });
});
