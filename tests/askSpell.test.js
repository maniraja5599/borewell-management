// Wrong spelling (owner, 30 Dec 2026): "how much disel left" is still a question about diesel. src/features/ask/askSpell.js
// A name is never made into another word, and when two readings are as near as each other it asks.
import { beforeAll, describe, expect, it } from 'vitest';
import { appSubject } from '../src/features/ask/askApp.js';
import { learn } from '../src/features/ask/askMath.js';
import { IDS, PACK } from '../src/features/ask/askModel.js';
import { understandAny } from '../src/features/ask/askSpell.js';
import { askMine, learnMine } from '../src/features/mywork/myAsk.js';
import { IDS_MY, PACK_MY } from '../src/features/mywork/myModel.js';

const P = (l, kind) => l.map((name) => ({ name, kind }));
const know = { today: '2026-12-29', subject: (t) => appSubject(t), rigs: [{ id: 'a', name: 'Rig 1' }, { id: 'b', name: 'Rig 2' }, { id: 'c', name: 'Bullet' }], people: P(['Murugan K', 'Selvam', 'Ravi Kumar', 'Muthusamy', 'Fathima', 'Palanisamy', 'Karthik', 'Deepa', 'Senthil', 'Billa'], 'customer'), places: P(['Attur', 'Rasipuram', 'Namakkal', 'Salem', 'Erode']) };
beforeAll(() => { learn(IDS, PACK); learnMine(IDS_MY, PACK_MY); });

// As people type it | what it is about (two when both are right).
const SAID = `
    how much disel left|diesel ; deisel balence|diesel ; diseal used this mounth|dieselused ; diesal expence last month|dieselused,spent ; proffit this month|profit
    prfit last mnth|profit ; profitt of rig 2|profit ; expence this month|spent ; expences today|spent ; expencess yesturday|spent
    expanse this week|spent ; yesturday expense|spent ; collecshun today|got ; colection yesterdy|got ; recived money today|got
    how much mony recieved today|got ; who has to pey|due ; who has to pay mony|due ; pendding amount|due ; panding bills|due
    balanse from customers|due ; custmer dues|due ; costumer balance|due ; how meny bores today|work ; how many bors this month|work
    totel feet this month|work ; total feets today|work ; how mny feet yesterday|work ; last mounth bores|work ; hamer life|hammers
    hammar life|hammers ; hammer lyf|hammers ; bitt size|bits ; bit sise|bits ; pip stock|pipes
    pipe stok|pipes ; pips left|pipes ; casing pype balance|pipes ; sallary to pay|salary ; salery pending|salary
    selary balance|salary ; stafs salary|salary ; operater best|operators ; best opreator|operators ; oprator speed|operators
    cash in hend|cash ; cash in hnd|cash ; bookng tomorow|booking ; tommorow bookings|booking ; next boking|booking
    tomorrow bore whare|booking ; quatation pending|quotes ; qutation open|quotes ; quotetion list|quotes ; agent comission|agents
    agent commision pending|agents ; insurence date|papers ; insurance expiery|papers ; permit expairy|papers ; emi dew|emi
    gst this mnth|gst ; gst totel|gst ; custamers count|customers ; how many custmers|customers ; last bil|lastbill
    lst bill|lastbill ; prise for 700 feet|price ; 700 feet prize|price ; rate for 700 feets|price ; avarage depth in attur|depth
    averege depth in salem|depth ; who come today|staff ; who is absant today|staff ; attendence today|staff ; attandance today|staff
    dealer balence|shops ; shop dew|shops ; which rig is bst|rigs ; bigest bill|topbore ; bigest bore|topbore
    best custamer|topcust ; compair this month and last month|compare ; why proffit less|why ; is the disel enogh|enough ; is diesel enuf|enough
    how to add a maneger|howto ; how to chenge the rate|howto ; how to crete bill|howto ; what needs me tody|todo ; nalla neram tomorow|panchang
    helo|hello ; thanx|thanks ; wat is the diesel stock|diesel ; hw much cash|cash ; expnse detials|spent
    profit nd loss|profit ; total incom this month|got,summary,work,profit ; murugn balance|person ; selvm balance|person ; muthusmy pending|person
`.split(/[;\n]/).map((x) => x.trim()).filter(Boolean).map((x) => x.split('|'));

describe('wrong spelling', () => {
    it('is still understood', () => {
        const off = SAID.filter(([q, id]) => { const [u] = understandAny(q, know); return !u.sure || !id.split(',').includes(u.id); });
        expect(off).toEqual([]);
    });
    it('shows which word it read as what', () => {
        expect(understandAny('wat is the profitt', know)[0].fixed).toContainEqual({ from: 'wat', to: 'what' });
        expect(understandAny('how much diesel left', know)[0].fixed).toBeUndefined();
    });
    it('never makes a name into another word', () => {
        const NAMES = 'Raja,Selvi,Kumar,Velu,Mani,Pandi,Sekar,Raman,Bharathi,Nithya,Sangeetha,Mathew,Dilip,Farook,Oviya,Thiru,Kathir,Bose,Paari,Sudha,Vani,Ammu,Billa,Prem,Dass,Pavithra,Rajkumar,Hussain,Aadhi,Punitha,Elango,Moorthi,Duraisamy,Chitra,Balaji,Sampath,Udaya,Nanda,Manoj,Kiran'.split(',');
        const wrong = [];
        for (const n of NAMES) for (const q of ['% balance', '% evlo tharanum', '% number', 'how much did % pay', '% sambalam', '%', 'call %']) {
            for (const u of understandAny(q.replace('%', n.toLowerCase()), know)) if ((u.fixed || []).some((f) => f.from === n.toLowerCase())) wrong.push(`${n}: ${q}`);
        }
        expect(wrong).toEqual([]);
    });
    it('does not guess at talk that is not about the work', () => {
        for (const q of ['oru joke sollu', 'who won the match', 'set an alarm for 6', 'i love you']) expect([q, understandAny(q, know)[0].sure && understandAny(q, know)[0].id]).toEqual([q, false]);
    });
    it('a word of the app that only sounds right', () => {
        for (const [q, id] of [['backupp irukka', 'backup'], ['wat is my vehical nomber', 'vehicles'], ['refral code sollu', 'refer']]) expect([q, understandAny(q, know)[0].id]).toEqual([q, id]);
    });
    it('is quick enough for a phone', () => {
        const t = performance.now(); for (const [q] of SAID) understandAny(q, know); expect((performance.now() - t) / SAID.length).toBeLessThan(60);
    });
});

describe('wrong spelling on the staff page', () => {
    const d = { ok: true, company: 'A', who: 'own', days: true, money: true, mark: true, said: [], worker: { id: 'w', name: 'Ramu', type: 'labour', joinedOn: '2026-10-01', wages: [{ from: '2026-10-01', perDay: 800 }] }, marks: [['2026-12-28', 'present'], ['2026-12-27', 'absent']], cash: [] };
    it('is understood too', () => {
        const got = [['my salry', 'salary'], ['my balence', 'balance'], ['my sallary balance', 'balance'], ['how many days wrked', 'days'], ['my attendence', 'days'], ['advnce taken', 'given'], ['leev evlo', 'leave'], ['my leeve this month', 'leave']].map(([q, id]) => [q, askMine(d, q, '2026-12-29').id || askMine(d, q, '2026-12-29').u?.id, id]);
        expect(got.filter(([, a, b]) => a !== b)).toEqual([]);
    });
});
