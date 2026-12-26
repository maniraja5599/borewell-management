// Bookings, calendar and price (owner, 25 Dec 2026, canvas boards 18 to 20). The bill made from a booking: bookingbill.e2e.mjs.
//   npx vite preview --port 4173   ·   node e2e/bookings.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';
import { putList, tools } from './bookings-data.mjs';

const h = await startHarness('bookings');
const { p, OUT, check, app, step, freshCompany, finish, closeSheets, popupProblems, openTile } = h;
const { top, tap, type, list, one, page } = tools(h);
const shot = (n) => p.screenshot({ path: `${OUT}/bk-${n}.png` });
const size = async (w) => { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(220); };
const go = async (t) => { await app((t) => window.boreBillApp.switchTab(t, false, false), t); await wait(300); };
const as = async (role, n, more = {}) => {
    await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), accessOf(role, RIGS.slice(0, n), more));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
};
const wide = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].at(-1); return [s, ...s.querySelectorAll('.tt-body, .bk-card, .bk-grid, .bk-wk')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className); });

await freshCompany();
await step('a new user: nothing extra, then the first booking', async () => {
    await go('tab-home');
    check('N1 Home of a new user has no booking card', !/Next bores/.test(await page('tab-home')), await page('tab-home'));
    check('N2 Menu has Bookings and Price', /Bores promised/.test(await openTile('Bookings') || ''), await top());
    check('N3 the empty page tells what it is for', /No bookings yet/.test(await top()), await top());
    await tap('#bkNew');
    check('N4 the form', /New booking.*Direct.*Through agent.*Customer.*Village.*Mobile.*Which day\?.*Advance/.test(await top()), await top());
    check('N5 one rig: nobody is asked for the rig', !/Which rig/.test(await top()));
    await tap('#bkSave');
    check('N6 without a name: told, not saved', /Type the customer/.test(await top()) && !(await list()).length, await top());
    await type('bkName', 'Murugan'); await type('bkPhone', '98427 12');
    await tap('#bkSave');
    check('N7 a half mobile number is not saved', !(await list()).length, await top());
    await type('bkPhone', '9842711111'); await type('bkVillage', 'Avinashi'); await type('bkFeet', '600');
    await tap('Tomorrow'); await tap('Re-bore'); await type('bkAdvance', '5000'); await tap('UPI');
    check('N8 what was typed stays when a chip is tapped', await app(() => ['bkName', 'bkVillage', 'bkFeet', 'bkAdvance'].map((i) => document.getElementById(i).value).join()) === 'Murugan,Avinashi,600,5000');
    await tap('#bkSave');
    const [b] = await list();
    check('N9 saved with everything', b?.name === 'Murugan' && b.job === 'rebore' && b.feet === 600 && /9842711111/.test(b.phone) && b.payments.length === 1 && b.payments[0].amount === 5000 && b.payments[0].mode === 'UPI', b);
    check('N10 the list shows it, with the rig and not "?"', /Tomorrow.*Murugan, Avinashi.*re-bore, 600 ft.*Advance ₹5,000/.test(await top()) && !/\?|No rig yet/.test(await top()), await top());
    await closeSheets(); await go('tab-home');
    check('N11 Home shows it before the first bill too', /Next bores.*Tomorrow.*Murugan/.test(await page('tab-home')), await page('tab-home'));
    check('N12 the customer book is not filled by a booking', await app(() => window.boreBillApp.customers.length) === 0);
});

await step('list, one booking, day, cancel', async () => {
    await putList(app); await wait(200);
    await go('tab-home');
    const t = await page('tab-home');
    check('L1 Home: late, today, tomorrow; not the ones later', /not billed yet Late one, Erode.*Today.*Gopal, Tiruppur.*Advance ₹15,000.*Tomorrow.*Selvam/.test(t) && !/Palladam/.test(t) && /See all 5/.test(t), t);
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await go('tab-home'); // drawn again: nothing else on Home asks for icons
    check('L1b every call button has its picture', await app(() => { const c = [...document.querySelectorAll('#tab-home .bk-call')]; return c.length === 2 && (!window.lucide || c.every((x) => x.querySelector('svg'))); }));
    await tap('#homeBookAll');
    const l = await top();
    check('L2 the list in groups', /This day is over.*Late one.*Today.*Gopal.*Tomorrow.*Selvam.*Muthu's customer, Palladam.*No date yet.*Rajendran/.test(l), l);
    check('L3 1 today, 1 late', /5 coming · 1 today · 1 late/.test(l), l);
    for (const w of [360, 411, 430]) { await size(w); const x = await popupProblems(`list ${w}`); check(`L4 fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); }
    await tap('Cancelled 1, 1 kept');
    check('L5 the cancelled one with its kept money', /Kept, Karur.*₹3,000 kept/.test(await top()), await top());
    await tap('Coming 5');
    await app(() => document.querySelector('.bk-row[data-id="b1"] .bk-row-b').click()); await wait(300);
    const o = await top();
    check('L6 one booking', /Gopal, Tiruppur.*Booked.*Drilling.*Bill made.*Advance ₹15,000.*98430 12345.*near the Perumal temple.*Make the bill/.test(o) && /₹10,000, .*UPI/.test(o), o);
    for (const w of [360, 430]) { await size(w); const x = await popupProblems(`one ${w}`); check(`L7 fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); }
    const wa = await app(() => decodeURIComponent(document.getElementById('bkWa').href));
    check('L8 the WhatsApp words are in English, with day, place, work and advance', /wa\.me\/919843012345/.test(wa) && /Hello Gopal,[^]*Your bore is booked for [^]*Place: Tiruppur, near the Perumal temple[^]*Work: new bore, 6\.5", about 500 ft[^]*Advance received: ₹15,000[^]*Sri Murugan Borewells/.test(wa), wa);
    await tap('#bkDayBtn'); await tap('Tomorrow'); await tap('#bkDaySave');
    check('L9 the day is changed, the rest stays', (await one('b1')).date > (await one('b5')).date && (await one('b1')).payments.length === 2 && /Sat|Sun|Mon|Tue|Wed|Thu|Fri/.test(await top()), await one('b1'));
    await tap('#bkEdit'); await type('bkVillage', 'Palladam'); await tap('#bkSave');
    check('L10 details changed, the money is not touched', (await one('b1')).village === 'Palladam' && (await one('b1')).payments.length === 2, await one('b1'));
    check('L11 the page behind shows the new village', /Gopal, Palladam/.test(await top()), await top());
    await tap('#bkStart');
    check('L12 Drilling started', Boolean((await one('b1')).startedAt), await top());
    await tap('#bkCancel'); await tap('#bkCancelGo');
    check('L13 with an advance the app asks what happened to it', (await one('b1')).status === 'open', await top());
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].at(-1); [...s.querySelectorAll('button')].find((x) => /^Given back today/.test(x.innerText)).click(); }); await wait(200);
    await tap('#bkCancelGo');
    const c = await one('b1');
    check('L14 given back: a minus today, nothing is lost', c.status === 'cancelled' && c.payments.length === 3 && c.payments.reduce((s, x) => s + x.amount, 0) === 0, c.payments);
    check('L15 it cannot be opened again with money that is gone', !(await app(() => Boolean(document.getElementById('bkReopen')))) && /Book them again/.test(await top()), await top());
    await closeSheets();
});

await step('advance: add, change, delete; cash in hand and Got follow', async () => {
    await putList(app);
    await app(() => window.boreBillApp.openBooking('b2')); await wait(300);
    await tap('#bkAddAdvance'); await type('bkAmt', '2500'); await tap('#bkAdvSave');
    check('A1 saved', (await one('b2')).payments[0]?.amount === 2500, await one('b2'));
    await tap('#bkAddAdvance');
    check('A2 what is there and the sum', /₹2,500.*Advance in all.*₹2,500/.test(await top()), await top());
    await type('bkAmt', '1000'); await app(() => document.getElementById('bkAmt').dispatchEvent(new Event('input', { bubbles: true })));
    check('A3 the sum goes with the typing', /Advance in all ₹3,500/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector('.bk-ic').click()); await wait(250);
    await type('bkAmt', '3000'); await tap('#bkAdvSave');
    check('A4 changed in its place', (await one('b2')).payments.length === 1 && (await one('b2')).payments[0].amount === 3000, (await one('b2')).payments);
    await closeSheets();
    await go('tab-expenses'); const cash = await app(() => document.body.innerText.replace(/\s+/g, ' '));
    check('A5 no NaN anywhere', !/NaN|undefined/.test(cash));
    await app(() => window.boreBillApp.openBooking('b2')); await wait(250); await tap('#bkAddAdvance');
    await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector('.bk-ic').click()); await wait(250);
    await tap('Delete this advance');
    await app(() => [...document.querySelectorAll('button')].filter((x) => x.getClientRects().length && x.innerText.trim() === 'Delete').at(-1)?.click()); await wait(400);
    check('A6 deleted after a question', (await one('b2')).payments.length === 0, (await one('b2')).payments);
    await closeSheets();
});

await step('customer chosen as on New Bill', async () => {
    await app(() => window.boreBillApp.openBookingForm()); await wait(300);
    await p.focus('#bkName'); await p.type('#bkName', 'Gov'); await wait(150);
    await app(() => document.querySelector('.bk-hit').click()); await wait(150);
    check('C1 a saved customer: name, mobile and village come', await app(() => [document.getElementById('bkName').value, document.getElementById('bkVillage').value].join()) === 'Govindan,Avinashi' && /99999/.test(await app(() => document.getElementById('bkPhone').value.replace(/\s/g, ''))));
    await tap('Through agent'); await app(() => [...document.querySelectorAll('.tt-sheet')].at(-1).querySelectorAll('button').forEach((x) => { if (/^M? ?Muthu/.test(x.innerText.replace(/\s+/g, ' ').trim())) x.click(); })); await wait(350);
    check('C2 the agent is on the form', /Muthu/.test(await app(() => document.querySelector('.bk-agent')?.innerText || '')), await top());
    await tap('#bkSave');
    const b = (await list()).find((x) => x.name === 'Govindan');
    check('C3 both are kept', b?.customerId === 'c2' && b.agent?.id === 'ag1', b);
    await app(() => window.boreBillApp.openBookingForm()); await wait(300);
    await type('bkName', 'Kept'); await type('bkPhone', '9843066666');
    check('C4 money kept from a cancelled booking is offered', /₹3,000 kept from the last booking/.test(await top()), await top());
    await tap('#bkSave');
    const k = (await list()).find((x) => x.name === 'Kept' && x.status === 'open');
    check('C5 it moves once', k?.payments[0]?.amount === 3000 && (await one('b6')).keptTo === k.id, [k, await one('b6')]);
    await closeSheets();
});

await step('three rigs: rig, calendar, Tamil date', async () => {
    await as('owner', 3); await putList(app, { rigs: RIGS.map((r) => r.id) }); await wait(200);
    await app(() => window.boreBillApp.openBookings()); await wait(300);
    check('R1 rig in each row, "No rig yet" where nobody chose', /Rig 1, new bore, 500 ft/.test(await top()) && /No rig yet/.test(await top()), await top());
    await app(() => window.boreBillApp.openBooking('b5')); await wait(300);
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].at(-1).querySelectorAll('.bk-act')].find((x) => /Choose/.test(x.innerText)).click()); await wait(300);
    check('R2 which rig: free or what it has that day', /Which rig goes\?.*Rig 1.*Free that day/.test(await top()), await top());
    await tap('#bkRigGo');
    check('R3 the rig is saved', Boolean((await one('b5')).rigId), await one('b5'));
    await tap('.is-close');
    await tap('Calendar');
    const c = await top();
    check('R4 a month with every day', await app(() => document.querySelectorAll('.bk-cell').length) >= 28 && /Sun Mon Tue/.test(c), c);
    await tap('#bkTamil'); await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].at(-1).querySelector('[data-key="tamil"]'); if (s.getAttribute('aria-checked') !== 'true') s.click(); }); await wait(200); await tap('Done');
    const tm = await top();
    check('R5 the Tamil date, Rahu Kalam', /Chithirai|Vaikasi|Aani|Aadi|Aavani|Purattasi|Aippasi|Karthigai|Margazhi|Thai|Maasi|Panguni/.test(tm) && /Rahu Kalam/.test(tm), tm);
    check('R5a good times and the times to leave out', /Nalla Neram.*Gowri Nalla Neram.*Rahu Kalam.*Yamagandam/.test(tm), tm);
    await tap('See the full day'); const leaf = await top(); const d1 = await app(() => [...document.querySelectorAll('.bk-big')].at(-1).innerText);
    check('R5b the full day', /year.*Leave out.*Kuligai.*Tithi.*Star.*Chandrashtamam.*Soolam.*Sunrise/.test(leaf), leaf);
    for (const w of [360, 430]) { await size(w); const x = await popupProblems(`leaf ${w}`); check(`R5c the full day fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); await shot(`leaf-${w}`); }
    await app(() => [...document.querySelectorAll('.bk-leaf .bk-arrow')].at(-1).click()); await wait(100);
    const d2 = await app(() => [...document.querySelectorAll('.bk-big')].at(-1).innerText);
    check('R5d the arrow goes to the next day', d1 !== d2, [d1, d2]);
    await tap('#bkLeafBook'); check('R5e book from the full day', Number(await app(() => document.getElementById('bkDate').value.slice(8))) === Number(d2), d2); await tap('.is-close');
    for (const w of [360, 411, 430]) { await size(w); const x = await popupProblems(`month ${w}`); check(`R6 fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); await shot(`month-${w}`); }
    const y = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].at(-1); const f = [...s.querySelectorAll('.bk-cell')].at(-1); f.click(); return f.dataset.day; }); await wait(200);
    await app((d) => [...document.querySelectorAll('.bk-cell')].find((x) => x.dataset.day === d).click(), y); await wait(300);
    check('R7 the same day twice: the form with that day', /New booking/.test(await top()) && await app(() => document.getElementById('bkDate').value) === y, [y, await top()]);
    await tap('.is-close'); await tap('By rig');
    check('R8 one line for each rig', /No rig yet/.test(await top()) && await app(() => document.querySelectorAll('.bk-wk').length) === 5, await top());
    for (const w of [360, 430]) { await size(w); const x = await popupProblems(`week ${w}`); check(`R9 fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); await shot(`week-${w}`); }
    await app((r) => document.querySelector(`.bk-slot[data-rig="${r}"] .bk-plus`)?.closest('button:not([disabled])')?.click() || [...document.querySelectorAll(`.bk-slot[data-rig="${r}"]:not([disabled])`)].find((x) => /free/.test(x.getAttribute('aria-label')))?.click(), RIGS[2].id); await wait(300);
    check('R10 "+" books that rig on that day', /New booking/.test(await top()) && await app(() => Boolean(document.getElementById('bkDate').value)), await top());
    await closeSheets();
});

await step('12 rigs and 1,200 bookings', async () => {
    await as('owner', 12);
    const more = Array.from({ length: 1200 }, (_, i) => ({ id: `x${i}`, name: `Customer ${i}`, phone: `+9198${String(10000000 + i)}`, village: 'Namakkal', feet: 500, job: 'new', dia: '6.5"', status: 'open', payments: [], createdAt: '2026-12-01T00:00:00Z', date: new Date(Date.now() + ((i % 60) - 5) * 864e5).toISOString().slice(0, 10), rigId: RIGS[i % 12].id }));
    await putList(app, { rigs: RIGS.map((r) => r.id), more });
    const ms = await app(async () => { const t = performance.now(); window.boreBillApp.openBookings(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - t); });
    check('B1 the page opens fast', ms < 700, `${ms} ms`);
    check('B2 60 at a time', await app(() => document.querySelectorAll('.tt-sheet .bk-row').length) <= 61 && /Show more/.test(await top()));
    await app(() => { const f = document.getElementById('bkFind'); f.value = 'Customer 777'; f.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(200);
    check('B3 search', await app(() => document.querySelectorAll('.tt-sheet .bk-row').length) === 1, await top());
    await tap('Calendar'); await tap('By rig');
    check('B4 12 rigs in the week, two on one day are "+1"', await app(() => document.querySelectorAll('.bk-wk').length) === 14 && !(await wide()).length, await wide());
    await closeSheets(); await go('tab-home');
    check('B5 Home shows five, not all', await app(() => document.querySelectorAll('#tab-home .bk-row').length) === 5);
});

await step('who sees and changes what', async () => {
    await as('owner', 2); await app(() => window.boreBillApp.saveToStorage('borebill_bookings', [])); await putList(app, { rigs: RIGS.map((r) => r.id) }); await wait(500);
    await as('viewer', 2, { userId: 'u-x', perms: { bills: true, all_rigs: true } });
    await app(() => window.boreBillApp.openBookings()); await wait(300);
    check('W1 view only: sees, no "+ New booking"', /Gopal/.test(await top()) && (await top()).match(/View only/g)?.length === 1 && !/New booking/.test(await top()), await top());
    await app(() => window.boreBillApp.openBooking('b1')); await wait(300);
    check('W2 view only: no button that changes', !/Make the bill|\+ Advance|Cancel booking|Change/.test(await top()), await top());
    await closeSheets(); await app(() => window.boreBillApp.openBookingForm()); await wait(200);
    check('W3 the form does not open', !/New booking/.test(await top()));
    await closeSheets(); await as('staff', 1, { role: 'office', userId: 'u-x', perms: { stock: true } }); await putList(app);
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    check('W4 office without bills: no tile', !(await app(() => [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent))).includes('Bookings'));
    await as('manager', 1, { userId: 'u-x', perms: { bills: true } }); await putList(app, { rigs: [RIGS[0].id] });
    await app(() => window.boreBillApp.openBooking('b1')); await wait(300);
    check('W5 a manager makes the bill', /Make the bill/.test(await top()), await top());
    await closeSheets();
});

await step('price on the phone', async () => {
    await as('owner', 1);
    await app(() => window.boreBillApp.openPrice()); await wait(300);
    const t = await top();
    check('P1 six depths with their totals', await app(() => document.querySelectorAll('.bk-price').length) === 6 && /500 ft ₹/.test(t) && /GST not added/.test(t), t);
    const at = (ft) => app((ft) => Number(document.querySelector(`.bk-price[data-ft="${ft}"] strong`).textContent.replace(/\D/g, '')), ft);
    const a = await at(500);
    await type('prCasing', '0'); await wait(200);
    check('P2 without pipe it is less', (await at(500)) < a, [a, await at(500)]);
    await tap('#prMore'); await type('prDepth', '550'); await tap('#prDepthOk');
    check('P3 another depth, in its place', await app(() => [...document.querySelectorAll('.bk-price')].map((x) => x.dataset.ft).join()) === '300,400,500,550,600,700,800');
    const wa = await app(() => decodeURIComponent(document.getElementById('prWa').href));
    check('P4 the message is the same numbers, in English', wa.includes('550 ft: ₹') && /GST is not added/.test(wa) && !/NaN|undefined/.test(wa), wa);
    for (const w of [360, 430]) { await size(w); const x = await popupProblems(`price ${w}`); check(`P5 fits ${w}`, !x.length && !(await wide()).length, [x, await wide()]); }
    const total = await at(550);
    await tap('#prQuote'); await wait(500);
    const q = await app(() => ({ d: window.boreBillApp.state.docType, ft: window.boreBillApp.state.totalDepth, t: Math.round(window.boreBillApp.billCalculations?.grandTotal ?? window.boreBillApp.lastTotals?.grandTotal ?? 0) }));
    check('P6 the quotation is ready with that depth', q.d === 'QUOTATION' && Number(q.ft) === 550 && (!q.t || q.t === total), [q, total]);
});

await finish();
