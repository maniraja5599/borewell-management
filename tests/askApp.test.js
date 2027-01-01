// Chittu knows the app itself (owner, 30 Dec 2026): the plan, the rates, the vehicles, a bill by its number … src/features/ask/askApp.js
import { describe, expect, it, vi } from 'vitest';
import { APP_ANSWERS, APP_IDS, appSubject } from '../src/features/ask/askApp.js';
import { APP_ASKABLE } from '../src/features/ask/askAppList.js';
vi.mock('../src/features/bookings/bookingStore.js', async (real) => ({ ...await real(), seesBookings: () => true }));

const ASKED = `
plan: my plan ; how many days left in my plan ; when does my plan end ; how much is the plan ; app price per year ; enoda plan epo mudiyum ; mera plan kab tak hai ; मेरा प्लान कब तक है ; ನನ್ನ ಪ್ಲಾನ್ ಯಾವಾಗ ಮುಗಿಯುತ್ತೆ ; ente plan eppol theerum
refer: my referral code ; how much did I earn by referral ; share my referral link
support: call drillrig support ; drillrig phone number ; my tickets
company: my gst number ; my upi id ; my address ; my logo ; my business name
team: my team ; who uses the app ; how many managers
approvals: approvals waiting ; who asked for my ok
backup: last backup ; is my data saved ; sync status ; backup irukka
version: app version ; what is new in the app
bin: recycle bin ; deleted bills ; restore deleted bill
booklink: my booking link ; booking requests
vehicles: how many rigs do i have ; rig 1 vehicle number ; list my vehicles ; गाड़ी नंबर
meter: compressor hours ; hour meter of rig 1 ; compressor service due ; oil change due
value: total value of my vehicles ; vehicle value
people: how many staff do i have ; who is the driver of rig 1
hours: hours worked this month
rates: my rates ; rate card list ; rate of 7 inch casing ; re-bore rate ; rate for 0 to 300 feet ; 4.75 inch rate
bought: hammer bought this month ; pipes bought this month
bits: which bit for the next bore ; next bore ku entha bit ; adutha bore ku endha bit podalam ; அடுத்த போருக்கு எந்த பிட் ; अगले बोर के लिए कौन सा बिट ; ಮುಂದಿನ ಬೋರ್‌ಗೆ ಯಾವ ಬಿಟ್ ; తర్వాతి బోర్‌కు ఏ బిట్ ; അടുത്ത ബോറിന് ഏത് ബിറ്റ് ; tomorrow which bit
toolinfo: how many bits do i have ; bit bought date ; bit sharpened how many times
billno: bill number 5 ; bill 112
billcount: total bills
discount: discount given this month ; total discount
bestmonth: which month was best
spendmonths: which month did i spend the most ; expenses month wise ; monthly expenses ; endha maasam selavu adhigam ; every month expenses ; yearly expenses ; किस महीने खर्च ज्यादा हुआ
smallbore: smallest bore
rebore: rebore count
hire: hired rig cost
howto: delete a bill ; change mobile number ; print bill ; quick menu ; police page ; apply gst in bill ; notifications ; how to install app
about: log out ; delete my account ; change language ; dark mode ; use on two phones ; who made you ; festival wishes ; moving text on top
whoru: what can i ask
cancelled: cancelled bookings
summary: year total
work: rig 2 work today
`.trim().split('\n').map((l) => { const [, id, q] = l.match(/^(\w+): (.*)$/); return [id, q.split(' ; ')]; });

describe('the app itself', () => {
    it.each(ASKED)('%s', (id, list) => { expect(list.map((q) => [q, appSubject(q)])).toEqual(list.map((q) => [q, id])); });
    it('questions about the work stay with the work', () => {
        for (const q of ['who has to pay', 'diesel left', 'rate for 700 feet', 'profit this month', 'murugan balance', 'how many bills this week', 'new customers this month', 'expenses this month', 'how many bores today', 'hammer life', 'plan for tomorrow',
            'bought diesel today', 'who came today', 'bookings tomorrow', 'salary to pay', 'best customer', 'what needs me today', 'insurance date', 'gst bills this month', 'maasam mudiya munnadiye boys advance vaangi kalichitangala evalo']) expect([q, appSubject(q)]).toEqual([q, '']);
    });
    it('every subject has an answer, a name and a picture', () => {
        for (const id of APP_IDS) { expect([id, typeof APP_ANSWERS[id]]).toEqual([id, 'function']); expect([id, APP_ASKABLE[id]?.length]).toEqual([id, 2]); }
    });
});

describe('words that belong to the question', () => {
    it('"hammer life" and "bit life" leave no word over, others still do', async () => {
        const { partsOf } = await import('../src/features/ask/askAnswers.js');
        expect(partsOf({ id: 'hammers', rest: 'life' }, '2026-12-30').left).toEqual([]);
        expect(partsOf({ id: 'bits', rest: 'life' }, '2026-12-30').left).toEqual([]);
        expect(partsOf({ id: 'hammers', rest: 'life banana' }, '2026-12-30').left).toEqual(['“banana”']);
        expect(partsOf({ id: 'cash', rest: 'life' }, '2026-12-30').left).toEqual(['“life”']);
    });
});
