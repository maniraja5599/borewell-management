// Chittu on a staff person's own page: what is understood, and that every number is right (src/features/mywork/myAsk.js).
import { describe, expect, it } from 'vitest';
import { askMine, notMarked, offersMine } from '../src/features/mywork/myAsk.js';

const T = '2026-12-29';
const day = (n) => { const d = new Date(`${T}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const base = (more = {}) => ({
    ok: true, company: 'Example Borewells', who: 'own', days: true, money: true, mark: true, said: [],
    worker: { id: 'w1', name: 'Ramu Kumar', type: 'labour', joinedOn: day(-70), wages: [{ from: day(-70), perDay: 800 }] },
    marks: Array.from({ length: 60 }, (_, i) => [day(i - 61), i % 9 === 4 ? 'absent' : i % 7 === 3 ? 'half' : 'present']),
    cash: [{ type: 'advance', amount: 2000, date: day(-40), paidBy: 'cash' }, { type: 'wage', amount: 9000, date: day(-3), paidBy: 'upi' }, { type: 'advance', amount: 3000, date: day(-2), paidBy: 'cash' }], ...more
});
const say = (q, d = base(), o = {}) => askMine(d, q, T, o).a;
const num = (t) => Number(String(t).replace(/[^\d]/g, ''));
// The sums again, by hand, without the code of the page.
const share = { present: 1, half: 0.5, absent: 0 };
const mine = (d, from, to) => { const m = d.marks.filter(([x]) => x >= from && x <= to); return { days: m.reduce((t, [, s]) => t + share[s], 0), pay: m.reduce((t, [, s]) => t + 800 * share[s], 0), leave: m.filter(([, s]) => s === 'absent').length }; };

// Who asks what, in English, Tanglish and Tamil. '' = it must ask back, never answer about somebody else as if it was them.
const ASKED = {
    "balance": `enakku evlo salary baaki?
How much is my salary balance?
salary balance
balance evlo
owner innum evlo kudukanum
enaku evlo varanum
எனக்கு எவ்வளவு சம்பளம் பாக்கி
innum evlo baaki iruku
pending salary
how much do I still get
how much does the owner owe me
advance evlo baaki iruku
advance balance
naan evlo tharanum
சம்பளம் பாக்கி எவ்வளவு
sambalam baki
my due
kanakku settle aagiducha
sambala bakki evlo
salry balance
enoda balance sollu
baaki evlo da
owner enaku evlo tharanum
how much is left
is my salary fully paid
how much will i get
என்னோட பேலன்ஸ்
மீதி சம்பளம் எவ்வளவு
total due
advance ellam kazhinjucha
how much advance is left
advance pending`,
    "salary": `My salary this month
intha maasam sambalam evlo
pona maasam sambalam evlo
salary in november
இந்த மாசம் சம்பளம் எவ்ளோ
how much did i earn last month
naan evlo sambarichen
salary
en sambalam
last 10 days salary
monthly salary evlo aachu
december salary
how much is my salary this month
intha maasam evlo sambathichen
this month
my earnings this week
salary from 1 dec to 15 dec
total salary till now
naan evlo sambalam vangunen nu illa evlo sambarichen
போன மாசம் எவ்ளோ சம்பளம்`,
    "days": `How many days did I work this month?
evlo naal vandhen
intha maasam ethana naal velaiku vandhen
pona maasam evlo naal velai
days worked
my attendance
attendance last month
எத்தனை நாள் வந்தேன்
இந்த மாசம் எவ்ளோ நாள் வேலைக்கு வந்திருக்கேன்
how many half days
total days
naan intha maasam evlo naal vandhen
number of days worked in november
present days
epo epo vandhen
velai naal evlo
how many days i came
days came last month
full days evlo`,
    "leave": `My leave this month
evlo naal leave
leave evlo potten
ethana naal varala
when was i absent
எத்தனை நாள் லீவு
pona maasam leave
how many days i did not come
leev evlo eduthen
how many leaves did i take
leave days in november
entha entha naal varala
absent days
லீவு எத்தனை நாள் போட்டேன்`,
    "given": `How much advance did I take?
advance evlo vanginen
advance
evlo advance vaangirukken
அட்வான்ஸ் எவ்ளோ வாங்கிருக்கேன்
intha maasam evlo panam vanginen
how much money did you give me this month
how much money i got last month
evlo panam kuduthanga
upi la evlo vandhuchu
how much paid
pona maasam advance
how much did i take
total advance till now
intha maasam advance evlo eduthen
cash ah evlo kuduthinga
பணம் எவ்ளோ வாங்கினேன்
november la evlo vanginen
money received this month
owner enaku evlo kudutharu
advanse evlo`,
    "lastmoney": `When did I get money last?
kadaisiya eppo panam vanginen
last payment
last salary eppo kuduthanga
eppo salary vandhuchu
கடைசியா எப்போ பணம் குடுத்தாங்க
salary eppo varum
last advance date
when was i paid
eppo advance vanginen
last ah evlo vanginen
latest payment
சம்பளம் எப்போ வரும்
when will i get my salary`,
    "unmarked": `Which days are not marked?
entha naal mark pannala
மார்க் பண்ணல எந்த நாள்
attendance missing days`,
    "rate": `What is my salary for a day?
oru naal sambalam evlo
daily wage evlo
oru naalaiku evlo kooli
ஒரு நாளைக்கு சம்பளம் எவ்வளவு
my salary per day
oru naal ku evlo
per day salary
naal kooli evlo
what is my daily salary
how much for one day
தினக்கூலி எவ்வளவு`,
    "compare": `This month against last month
pona maasam vida intha maasam evlo
why is my salary less
yen salary kammi
last month vs this month
pona maasatha vida kammiya
why did i get less this month`,
    "day": `was i present yesterday
nethu naan vandhena
nethu attendance potangala
24 dec leave ah
நேத்து வந்தேனா
did i come on monday
innaiku mark pannangala
today
yesterday
is today marked
nethu leave ah
25/12 vandhena
15 december`,
    "joined": `when did i join
naan eppo join panninen
நான் எப்போ சேர்ந்தேன்
joining date
how long have i been working here since joining`,
    "wrong": `my attendance is wrong
salary thappa iruku
கணக்கு தப்பா இருக்கு
naan nethu vandhen but absent nu thappa iruku
this is not correct`,
    "family": `en family ku epdi kaatrathu`,
    "details": `aadhaar epdi kudukanum
my address`,
    "howmark": `how to mark attendance
naan innaiku vandhen epdi podrathu
epdi mark panrathu`,
    "holiday": `how many holidays`,
    "hello": `hi
vanakkam
hai chittu`,
    "thanks": `thank you
nandri`,
    "whoru": `who are you`,
    "shop": `today profit evlo
how many bores this month
diesel evlo iruku
customer balance
intha maasam evlo bill potom
staff salary evlo
operator salary
weather
company profit
how much diesel used
next bore enga
rig 1 enga iruku
bill podanum`,
    "": `Kumar salary evlo
selvam advance evlo
murugan evlo naal vandhan
Raju leave
asdf qwer
Kumar evlo vanginan
anbu balance
ravi attendance
xyz salary
kumar joined
मेरी सैलरी कितनी है`,
};
describe('what is asked', () => {
    for (const [id, list] of Object.entries(ASKED)) it(id || 'asks back', () => { for (const q of list.split('\n')) expect([q, askMine(base(), q, T).u.id]).toEqual([q, id]); });
});

describe('the numbers', () => {
    const d = base(); const dec = mine(d, '2026-12-01', T); const nov = mine(d, '2026-11-01', '2026-11-30'); const all = mine(d, '2026-01-01', T);
    it('balance = all salary less all that was given', () => { expect(num(say('enakku evlo salary baaki?').head)).toBe(all.pay - 14000); expect(say('enakku evlo salary baaki?').head).toMatch(/^Ungalukku innum/); });
    it('salary of a month', () => { expect(say('salary in november').head).toBe(`Salary last month: ₹${nov.pay.toLocaleString('en-IN')}`); expect(num(say('intha maasam sambalam').head)).toBe(dec.pay); });
    it('days and leave', () => { expect(say('how many days did i work').head).toContain(`${dec.days} day`); expect(say('pona maasam leave').head).toContain(`${nov.leave} naal`); expect(say('my leave').rows[0].e).toBe(String(dec.leave)); });
    it('money given: by time, only advance, only UPI', () => { expect(num(say('how much money you gave this month').head)).toBe(12000); expect(num(say('intha maasam advance evlo').head)).toBe(3000); expect(say('upi la evlo vandhuchu').head).toContain('9,000'); expect(say('advance evlo').sub).toContain('5,000'); });
    it('goes on from the question before', () => { const { u } = askMine(d, 'my leave this month', T); expect(askMine(d, 'pona maasam?', T, { last: u }).a.head).toContain('leave'); });
    it('two months side by side', () => { const a = say('this month vs last month'); expect(a.rows[0].e).toBe(String(dec.days)); expect(a.rows[0].s).toContain(String(nov.days)); expect(a.note).toMatch(/till today only/); });
    it('days nobody marked are said', () => { expect(notMarked(d, '2026-12-01', T, T)).toEqual([day(-1)]); expect(say('days worked').rows[0].e).toBe('1'); });
    it('advance more than the salary', () => { const x = say('salary balance', base({ marks: [[day(-5), 'present']] })); expect(x.head).toBe('₹13,200 of the advance is left to work off'); });
    it('all settled', () => { expect(say('salary balance', base({ marks: [], cash: [] })).head).toMatch(/All is settled/); });
});

describe('never wrong', () => {
    it('no salary entered: it does not add up with zero', () => { const d = base({ worker: { ...base().worker, wages: [] } }); for (const q of ['salary balance', 'my salary', 'daily wage evlo']) { const a = say(q, d); expect(a.head).toMatch(/not entered|podala/); expect(JSON.stringify(a)).not.toMatch(/₹/); } });
    it('salary entered later than the first days: said', () => { const d = base({ worker: { ...base().worker, wages: [{ from: day(-10), perDay: 800 }] } }); expect(say('salary balance', d).note).toMatch(/no salary is entered/); });
    it('the owner closed the money or the days', () => {
        expect(say('salary balance', base({ money: false, cash: [] })).head).toMatch(/has not opened/); expect(JSON.stringify(say('yesterday', base({ money: false })))).not.toMatch(/₹/);
        expect(say('days worked', base({ days: false })).head).toMatch(/has not opened/); expect(JSON.stringify(say('this month vs last month', base({ days: false })))).not.toMatch(/Days|Leave/);
        expect(JSON.stringify(say('my salary', base({ days: false })))).not.toMatch(/Days worked/);
        expect(offersMine(base({ money: false }))).toEqual(['days', 'leave', 'unmarked', 'compare']);
    });
    it('a day told but not yet OK is not counted, and said', () => { const a = say('days worked', base({ said: [[T, 'present', 'new']] })); expect(a.head).toContain(`${mine(base(), '2026-12-01', T).days} day`); expect(a.note).toMatch(/waiting for the owner/); });
    it('days to come and days before', () => { expect(say('salary next month').head).toMatch(/not come yet/); expect(say('salary in january').head).toMatch(/Nothing is here/); });
    it('no signal is said on every answer', () => { for (const q of ['salary balance', 'days worked', 'leave']) expect(say(q, base(), { staleDay: 'yesterday' }).note).toMatch(/No signal. This is from yesterday/); });
    it('a family phone hears the name and cannot send', () => { const o = { family: true }; expect(say('salary balance', base(), o).head).toMatch(/^Ramu still gets/); expect(say('my salary is wrong', base(), o)).toMatchObject({ act: '' }); expect(say('days', base(), o).head).not.toMatch(/you/i); });
    it('paid by the month', () => { const d = base({ worker: { ...base().worker, wages: [{ from: day(-70), perMonth: 31000 }] } }); expect(say('oru naal sambalam', d).head).toContain('31,000'); expect(say('oru naal sambalam', d).note).toContain('1,000'); });
});
