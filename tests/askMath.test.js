import { describe, expect, it } from 'vitest';
import { feetIn, hideNames, langOf, periodIn, ideasIn, sound, tokens, understand, understandAll } from '../src/features/ask/askMath.js';

const know = {
    today: '2026-12-29', rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }, { id: 'c', name: 'Bullet' }],
    people: ['Murugan K', 'Selvam', 'Ravi Kumar', 'Muthusamy', 'Fathima'].map((name) => ({ name, kind: 'customer' })), places: ['Attur', 'Rasipuram', 'Namakkal'].map((name) => ({ name }))
};
const ask = (q, more = {}) => understand(q, { ...know, ...more });

// Real sentences: English, Tanglish, Tamil, with the spellings people type.
const ASKED = {
    due: ['who has to pay', 'yaar panam tharanum', 'யார் பணம் தரணும்', 'baaki evlo', 'evlo panam varanum', 'total pending amount', 'who owes me money', 'show all dues', 'all bills and dues', 'list of unpaid customers', 'baki list', 'customer pending list', 'which customer owes the most', 'enaku yaar panam tharanum'],
    topay: ['naan yaaruku panam kudukanum', 'நான் யாருக்கு பணம் கொடுக்கணும்', 'how much should i pay', 'what do we have to pay', 'naan evlo kudukanum', 'நான் எவ்வளவு கொடுக்கணும்'],
    shops: ['kadaiku evlo kudukanum', 'dealer balance', 'கடைக்கு எவ்வளவு பாக்கி'],
    salary: ['staff sambalam evlo kudukanum', 'சம்பளம் எவ்வளவு கொடுக்கணும்', 'salary pending', 'helper ku evlo sambalam'],
    staff: ['innaiku yaar vandhanga', 'who came today', 'இன்னைக்கு யார் வரல', 'who is on leave today'],
    work: ['innaiku evlo bore', 'today bores', 'how many feet today', 'இந்த மாசம் எத்தனை போர்', 'rig 2 evlo adi', 'pona maasam evlo bore pottom', 'dec 25 bores', 'last 7 days feet', 'how many bills this week', 'pona varusham evlo bore', 'intha maasam motham evlo bore', 'total feet this month'],
    diesel: ['diesel evlo iruku', 'டீசல் எவ்வளவு இருக்கு', 'how much diesel is left in rig 1', 'disel balance', 'bullet diesel', 'total diesel'],
    dieselused: ['diesel used this month', 'intha maasam diesel selavu', 'இந்த மாசம் டீசல் எவ்வளவு ஆச்சு', 'how much did we spend on diesel last month'],
    pipes: ['pipe stock', '7 inch casing evlo iruku', 'பைப் எவ்வளவு இருக்கு'], bits: ['bit size', 'bit maathanuma'], hammers: ['hammer life', 'hammer evlo adi pottuchu'], stock: ['stock'],
    cash: ['cash in hand', 'kaila evlo kaasu iruku', 'கையில எவ்வளவு பணம் இருக்கு', 'cash now', 'naan evlo cash vechuruken'],
    booking: ['naalaiku enga bore', 'நாளைக்கு எங்க போர்', 'next bookings', 'tomorrow'],
    depth: ['attur la evlo adi', 'average depth in rasipuram', 'ஆத்தூர்ல எவ்வளவு ஆழம்', 'how deep is attur', 'namakkal la evlo bore'],
    price: ['700 adi evlo aagum', 'price for 700 feet', '700 அடி எவ்வளவு ஆகும்', '700ft rate', 'விலை 850 அடி'],
    quotes: ['quotation evlo pending'], lastbill: ['last bill', 'kadaisi bore evlo adi'], papers: ['insurance eppo mudiyuthu', 'fc eppo mudiyum', 'எஃப்சி எப்போ முடியும்'], emi: ['emi eppo'], agents: ['agent commission evlo kudukanum', 'agentuku evlo tharanum'],
    panchang: ['nalla neram', 'இன்னைக்கு ராகு காலம்'], operators: ['best operator', 'which operator drilled the most', 'yaar adhigama adi pottanga', 'operator speed'], rigs: ['which rig is best', 'entha rig adhigama bore pottathu'],
    profit: ['laabam evlo', 'intha maasam laabam', 'profit last month', 'இந்த மாசம் லாபம் எவ்வளவு', 'profit of rig 2'], got: ['innaiku evlo panam vandhuchu', 'collection today', 'இன்னைக்கு வசூல்', 'what did we earn in november'], spent: ['nethu selavu evlo', 'expenses this week', 'நேத்து செலவு', 'expences today', 'pona vaaram evlo selavu'],
    person: ['murugan evlo tharanum', 'முருகன் எவ்வளவு தரணும்', 'முருகனுக்கு பாக்கி', 'murugan', 'muthusami balance', 'selvam sambalam', 'ஃபாத்திமா பாக்கி'], gst: ['gst this month'],
    howto: ['bill epdi podrathu', 'how to add a manager', 'rate epdi maathurathu', 'how do i send a bill', 'where can i change the rate', 'bill la gst epdi podrathu'],
    hello: ['hello', 'vanakkam', 'வணக்கம்'], thanks: ['thanks', 'நன்றி'], whoru: ['who are you', 'nee yaar'], summary: ['intha maasam epdi iruku', 'today', 'how is business', 'இன்னைக்கு நிலவரம்']
};

describe('Ask DrillRig understands', () => {
    for (const [id, list] of Object.entries(ASKED)) it(id, () => { for (const q of list) { const u = ask(q); expect([q, u.id, u.sure]).toEqual([q, id, true]); } });

    it('asks back when it is not sure', () => {
        for (const q of ['asdf qwer', 'what is the balance', 'how much now', 'rig 2', '', '???']) expect([q, ask(q).sure]).toEqual([q, false]);
    });
    it('finds the person, the rig, the feet, the place and the day', () => {
        expect(ask('முருகனுக்கு பாக்கி').people.map((p) => p.name)).toEqual(['Murugan K']);
        expect(ask('selvam-kitta evlo').people[0].name).toBe('Selvam');
        expect(ask('ரிக் 2 டீசல்').rig.id).toBe('b');
        expect(ask('second rig bores').rig.id).toBe('b');
        expect(ask('bullet diesel').rig.id).toBe('c');
        expect(ask('rig 2 evlo adi').feet).toBe(0);
        expect(ask('1,200 adi evlo aagum').feet).toBe(1200);
        expect(ask('attur la 700 adi evlo aagum')).toMatchObject({ id: 'price', feet: 700, places: [{ name: 'Attur' }] });
        expect(feetIn(tokens('700ft'))).toBe(700);
    });
    it('two people with one name: both, the village says which', () => {
        const people = [{ name: 'Ravi', kind: 'cash' }, { name: 'Ravi Kumar', kind: 'customer', place: 'Salem' }, { name: 'Ravi S', kind: 'customer', place: 'Paramathi' }];
        const names = (q) => ask(q, { people }).people.map((x) => x.name).sort();
        expect(names('ravi')).toEqual(['Ravi', 'Ravi Kumar', 'Ravi S']);
        expect(names('ravi kumar evlo tharanum')).toEqual(['Ravi Kumar']);
        expect(names('ravi paramathi evlo tharanum')).toEqual(['Ravi S']);
        expect(names('பரமத்தி ரவி பாக்கி')).toEqual(['Ravi S']);
    });
    it('knows the days', () => {
        const day = (q, today = know.today) => { const t = tokens(q); const p = periodIn(t, ideasIn(t).ideas, today); return p && [p.from, p.to]; };
        expect(day('today')).toEqual(['2026-12-29', '2026-12-29']);
        expect(day('நேத்து')).toEqual(['2026-12-28', '2026-12-28']);
        expect(day('naalaiku')).toEqual(['2026-12-30', '2026-12-30']);
        expect(day('day after tomorrow')).toEqual(['2026-12-31', '2026-12-31']);
        expect(day('this week')).toEqual(['2026-12-28', '2027-01-03']);
        expect(day('pona vaaram')).toEqual(['2026-12-21', '2026-12-27']);
        expect(day('last month')).toEqual(['2026-11-01', '2026-11-30']);
        expect(day('last month', '2027-01-05')).toEqual(['2026-12-01', '2026-12-31']);
        expect(day('november', '2027-01-05')).toEqual(['2026-11-01', '2026-11-30']);
        expect(day('feb 2026')).toEqual(['2026-02-01', '2026-02-28']);
        expect(day('5 jan')).toEqual(['2027-01-05', '2027-01-05']);
        expect(day('25/12')).toEqual(['2026-12-25', '2026-12-25']);
        expect(day('last 7 days')).toEqual(['2026-12-23', '2026-12-29']);
        expect(day('this year')).toEqual(['2026-01-01', '2026-12-31']);
        expect(day('may i ask')).toBe(null);
    });
    it('goes on from the last question', () => {
        const last = ask('intha maasam evlo bore');
        expect(ask('rig 2?', { last })).toMatchObject({ id: 'work', again: true, sure: true, rig: { id: 'b' }, period: { from: '2026-12-01' } });
        expect(ask('last month?', { last })).toMatchObject({ id: 'work', period: { from: '2026-11-01' } });
        expect(ask('naalaiku?', { last })).toMatchObject({ id: 'booking' });
        expect(ask('800 adi', { last: ask('700 adi evlo aagum') })).toMatchObject({ id: 'price', feet: 800 });
        expect(ask('diesel', { last }).id).toBe('diesel'); // a new question is a new question
    });
    it('remembers what it was told', () => {
        const u = ask('what is the balance'); expect(u.key).toBeTruthy();
        const learned = [{ key: u.key, id: 'cash' }];
        expect(ask('what is the balance', { learned })).toMatchObject({ id: 'cash', sure: true });
        expect(ask('what is the balance today', { learned })).toMatchObject({ id: 'cash', period: { k: 'day' } });
        expect(ask('who has to pay', { learned }).id).toBe('due');
    });
    it('one sound for one word', () => {
        for (const [a, b] of [['முருகன்', 'Murugan'], ['ரிக்', 'rig'], ['சம்பளம்', 'sambalam'], ['நாளைக்கு', 'naalaikku'], ['காசு', 'kaasu']]) expect([a, sound(a)]).toEqual([a, sound(b)]);
        for (const [a, b] of [['bit', 'feet'], ['now', 'nov'], ['bill', 'feel']]) expect(sound(a)).not.toBe(sound(b));
    });
    it('tells the language', () => {
        expect(['who has to pay', 'yaar tharanum', 'யார் தரணும்', 'డీజిల్ ఎంత', 'डीज़ल कितना'].map(langOf)).toEqual(['en', 'tl', 'ta', 'other', 'other']);
    });
    it('hides names and numbers before a report', () => {
        const names = ['Murugan K', 'Attur'];
        expect(hideNames('Murugan has to pay ₹45,000 in Attur', names)).toBe('●●● has to pay ●●● in ●●●');
        expect(hideNames('முருகனுக்கு 9876543210', names)).not.toMatch(/முருக|\d/);
        expect(hideNames('who has to pay', names)).toBe('who has to pay');
    });
    it('is quick with 5,000 names', () => {
        const people = Array.from({ length: 5000 }, (_, i) => ({ name: `Person${i} Kumar${i % 50}`, kind: 'customer' }));
        const t = performance.now(); ask('murugan evlo tharanum', { people }); expect(performance.now() - t).toBeLessThan(400);
    });
});

describe('asked while reading its answers (29 Dec 2026)', () => {
    const know = { today: '2026-12-29', rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }], people: [{ name: 'Muthusamy K', kind: 'customer', place: 'Sendamangalam', id: 1 }, { name: 'Venkatasubramanian', kind: 'staff', place: 'Rig 1', id: 2 }], places: [{ name: 'Salem' }, { name: 'Velur' }], kinds: [] };
    const ask = (q, last = null) => understandAll(q, { ...know, last })[0];
    it.each([
        ['how much did rig 1 collect this month', 'got'], ['who should i collect from', 'due'], ['bank balance', 'bank'], ['bores in Salem', 'work'], ['Velur la evlo baaki', 'due'],
        ['which rig made the least profit', 'rigs'], ['bores deeper than 800 feet', 'work'], ['how to give discount', 'howto'], ['which village has the most bores', 'places']
    ])('%s: %s', (q, id) => { const u = ask(q); expect([u.sure, u.id]).toEqual([true, id]); });
    it('the first part of a name is enough', () => {
        for (const [q, name] of [['Muthu balance', 'Muthusamy K'], ['Venkat ku evlo salary', 'Venkatasubramanian']]) { const u = ask(q); expect([u.id, u.people[0]?.name]).toEqual(['person', name]); }
    });
    it('"today" after an answer that has no days is a new question; after one that has, it goes on', () => {
        expect(ask('today', ask('shop dues')).id).toBe('summary');
        expect(ask('bank balance', ask('which village has the most dues')).id).toBe('bank');
        expect(ask('today', ask('bores this month')).id).toBe('work');
        expect(ask('only cash', ask('collection this month'))).toMatchObject({ id: 'got', modes: ['cash'] });
    });
});
