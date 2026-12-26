// Customers ask for a bore by the own link (26 Dec 2026): their page b/index.html, "Requests" on Bookings, link + QR, the QR on the bill.
//   npx vite preview --port 4173   ·   node e2e/booklink.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';
import { tools } from './bookings-data.mjs';

const h = await startHarness('booklink');
const { p, OUT, check, app, step, freshCompany, finish, closeSheets, popupProblems, rpcStub, openTile } = h;
const { top, tap, list, page } = tools(h);
const BASE = process.env.E2E_BASE || 'http://localhost:4173';
const shot = (n, full = false) => p.screenshot({ path: `${OUT}/bl-${n}.png`, fullPage: full });
const size = async (w) => { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wait(200); };
const calls = [];
const NOW = new Date().toISOString();
let link = null;
let rows = [];
let site = { ok: true, found: true, name: 'Sri Murugan Borewells', place: 'Erode, Tamil Nadu', on: true, phone: null };
let sent = { ok: true, name: 'Sri Murugan Borewells', phone: '9443012345' };
rpcStub('drillrig_book_page', (b) => { calls.push(['page', b]); return site; });
rpcStub('drillrig_book_send', (b) => { calls.push(['send', b]); return sent; });
rpcStub('drillrig_book_requests', () => { calls.push(['requests']); return { ok: true, see: true, link, rows }; });
rpcStub('drillrig_book_link', (b) => { calls.push(['link', b]); link = { slug: 'sri-murugan-borewells', on: b.p_on }; return { ok: true, ...link }; });
rpcStub('drillrig_book_answer', (b) => { calls.push(['answer', b]); rows = rows.filter((r) => r.id !== b.p_id); return { ok: true }; });
const n = (k) => calls.filter((c) => c[0] === k).length;
const last = (k) => calls.filter((c) => c[0] === k).at(-1)?.[1];

// ---- the customer
const cust = () => app(() => document.body.innerText.replace(/\s+/g, ' '));
const visit = async (q = '?sri-murugan-borewells') => { await p.goto(`${BASE}/b/index.html${q}`, { waitUntil: 'networkidle0' }); await wait(200); };
const fill = (name, v) => app((name, v) => { const e = document.forms[0].elements[name]; e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, name, v);
const press = async (sel) => { await p.click(sel); await wait(350); };
const small = () => app(() => [...document.querySelectorAll('.btn, .row span, label.f input')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height < 44).map((e) => e.id || e.textContent));

await step('the page of the customer', async () => {
    await size(360); await visit();
    const t = await cust();
    check('C1 the company and the questions, no price', /Sri Murugan Borewells.*Erode, Tamil Nadu.*Book a bore.*New bore.*Re-bore.*Your name.*Mobile number.*Village or place.*When\?.*Send to Sri Murugan Borewells/.test(t) && !/₹|price/i.test(t), t);
    for (const w of [320, 360, 430]) { await size(w); check(`C2 fits ${w}, every button big enough`, await app(() => document.documentElement.scrollWidth <= innerWidth) && !(await small()).length, await small()); }
    await shot('1-customer', true);
    await press('#send');
    check('C3 nothing typed: told, nothing sent', /Type your name/.test(await cust()) && !n('send'));
    await fill('name', 'Kumar'); await fill('phone', '12345'); await press('#send');
    check('C4 a wrong number is told', /10-digit mobile/.test(await cust()) && !n('send') && await app(() => document.activeElement.name === 'phone'));
    check('C4b the words stand under the box, in sight', await app(() => { const s = document.getElementById('say').getBoundingClientRect(); const b = document.getElementById('fPhone').getBoundingClientRect(); return s.top - b.bottom < 20 && s.bottom < innerHeight; }));
    check('C4c the letters in the boxes are 16 or more (an iPhone zooms in on smaller ones)', await app(() => parseFloat(getComputedStyle(document.forms[0].elements.name).fontSize) >= 16));
    await shot('2-wrong');
    await fill('phone', '+91 98765 43210'); await press('#send');
    check('C5 the village is a must', /Type the village/.test(await cust()) && !n('send'));
    await fill('village', 'Perundurai');
    await app(() => { navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 11.27512, longitude: 77.58 } }); });
    await press('#loc');
    check('C6 the location is added, and can be taken off', /Location added/.test(await cust()));
    await app(() => document.querySelector('[value=rebore]').click()); await app(() => document.querySelector('[value=week]').click());
    await press('#send');
    const s = last('send');
    check('C7 sent with everything', s?.p_slug === 'sri-murugan-borewells' && JSON.stringify(s.p) === JSON.stringify({ name: 'Kumar', phone: '9876543210', village: 'Perundurai', job: 'rebore', when: 'week', website: '', lat: 11.27512, lng: 77.58 }), s);
    check('C8 "Sent", with the number to call', /Sent Sri Murugan Borewells got your request. They call you on 98765 43210. Call 94430 12345/.test(await cust()) && await app(() => document.getElementById('call').href === 'tel:+919443012345'), await cust());
    await shot('3-sent');
    check('C9 nothing of the app is loaded, no visit is counted', await app(() => !performance.getEntriesByType('resource').some((r) => /main-|gtag|google-analytics|supabase-js/.test(r.name))));
});
await step('the page when something is not right', async () => {
    site = { ...site, on: false, phone: '9443012345' }; await visit();
    check('W1 switched off: call them', /No booking here now.*Call 94430 12345/.test(await cust()), await cust());
    site = { ok: true, found: false }; await visit('?nobody');
    check('W2 a wrong link', /wrong or old/.test(await cust()));
    await visit('');
    check('W3 no name in the link', /not complete/.test(await cust()));
    site = { ok: true, found: true, name: 'A&B <b>Bore</b>', place: null, on: true, phone: null }; await visit('?a&utm=1');
    check('W4 the name is only words, never code', /A&B <b>Bore<\/b>/.test(await cust()) && last('page').p_slug === 'a', await cust());
    sent = { ok: false, phone: '9443012345', error: 'Many requests came today. Please call them.' };
    await fill('name', 'K'); await fill('phone', '9876543210'); await fill('village', 'E'); await press('#send');
    check('W5 too many today: call them', /Not sent Many requests came today.*Call 94430 12345/.test(await cust()), await cust());
});

// ---- the owner
await size(390);
await freshCompany();
const as = async (role, more = {}) => { await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), accessOf(role, RIGS.slice(0, 2), more)); await p.reload({ waitUntil: 'networkidle0' }); await wait(700); };
const home = async () => { await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(300); };
await step('an owner without a link', async () => {
    await as('owner'); await wait(4200);
    check('O1 the server is not asked while there is no link', n('requests') === 0);
    await openTile('Bookings');
    check('O2 one quiet row', /Your booking link Customers send their name and place to you/.test(await top()) && !/Requests/.test(await top()), await top());
    await tap('#bkLink'); await wait(300);
    check('O3 how it works, before anything is made', /You send the link on WhatsApp.*No price is shown.*Make my link/.test(await top()) && !n('link'), await top());
    await shot('4-how');
    await tap('#bkMakeLink'); await wait(500);
    check('O4 the link with its QR', /drillrig\.in\/b\/\?sri-murugan-borewells/.test(await top()) && await app(() => document.querySelector('.bk-qr').width > 100), await top());
    check('O5 the QR on the bill is off until the owner wants it', await app(() => document.getElementById('bkQrBill').getAttribute('aria-checked') === 'false' && document.getElementById('rcptBookBox').style.display === 'none' && window.boreBillApp.brand.bookSlug === 'sri-murugan-borewells'));
    for (const w of [360, 411, 430]) { await size(w); check(`O6 fits ${w}`, !(await popupProblems(`link ${w}`)).length, await popupProblems(`link ${w}`)); }
    await shot('5-link');
    const wa = await app(() => decodeURIComponent(document.getElementById('bkLinkWa').href));
    check('O7 the WhatsApp words', /^https:\/\/wa\.me\/\?text=Need a borewell\?/.test(wa) && /https:\/\/drillrig\.in\/b\/\?sri-murugan-borewells/.test(wa), wa);
    await tap('#bkTake'); await wait(400);
    check('O8 no requests now', last('link').p_on === false && /Off now/.test(await top()), await top());
    await tap('#bkTake'); await wait(400);
    await tap('#bkQrBill'); await wait(300);
    check('O9 the QR is on the bill', await app(() => document.getElementById('rcptBookBox').style.display === 'flex' && document.getElementById('rcptBookQr').width > 100 && /sri-murugan/.test(document.getElementById('rcptBookLink').textContent)));
    await size(411); await app(() => { const c = document.getElementById('printableBillCard').cloneNode(true); c.id = 'zzPaper'; c.style.cssText = 'position:fixed;inset:0;z-index:2147483000;overflow:auto;background:#fff'; const q = c.querySelector('canvas#rcptBookQr'); q.getContext('2d').drawImage(document.getElementById('rcptBookQr'), 0, 0); document.querySelectorAll('.tt-overlay').forEach((o) => { o.style.visibility = 'hidden'; }); document.body.append(c); c.scrollTop = 1e5; }); await shot('5b-bill');
    check('O10 the strip stays inside the paper', await app(() => { const b = document.querySelector('#zzPaper .rcpt-book').getBoundingClientRect(); const c = document.getElementById('zzPaper').getBoundingClientRect(); document.getElementById('zzPaper').remove(); document.querySelectorAll('.tt-overlay').forEach((o) => { o.style.visibility = ''; }); return b.width > 200 && b.right <= c.right && b.height < 110; }));
    await tap('#bkQrSave'); await wait(1500);
    check('O11 the picture for the lorry is saved', /Saved Booking-QR/.test(await app(() => document.body.innerText)));
});
await step('requests come', async () => {
    rows = [
        { id: 'r1', name: 'Kumar', phone: '9876543210', village: 'Perundurai', lat: 11.27512, lng: 77.58, job: 'new', when: 'month', at: NOW },
        { id: 'r2', name: 'Selvi Lakshmanan Periyasamy Gounder', phone: '9876500000', village: 'Uthukuli Sengapalli Periyapalayam', lat: null, lng: null, job: 'rebore', when: 'asking', at: NOW },
        { id: 'r3', name: 'Junk', phone: '9000000000', village: 'x', lat: null, lng: null, job: 'new', when: 'week', at: NOW }
    ];
    await closeSheets(); await app(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'drillrig-alert' } }))); await wait(600); await home();
    check('R1 Home tells it, before the first bill too', /Next bores.*3 New requests/.test(await page('tab-home')), await page('tab-home'));
    await shot('6-home');
    await tap('#homeRequests'); await wait(400);
    const t = await top();
    check('R2 on top of Bookings, with Call, Accept, No', /Requests 3 From your link Kumar Perundurai.*New bore, this month Call 98765 43210 See the place on the map Accept No Selvi.*Re-bore, only asking/.test(t), t);
    for (const w of [360, 411, 430]) { await size(w); check(`R3 fits ${w}`, !(await popupProblems(`req ${w}`)).length, await popupProblems(`req ${w}`)); }
    await shot('7-requests');
    await app(() => document.querySelector('.bk-req[data-id=r1] .is-soft').click()); await wait(400);
    check('R4 Accept: the booking form with their words', await app(() => ['bkName', 'bkPhone', 'bkVillage'].map((i) => document.getElementById(i).value.replace(/\D*(\d[\d ]+)/, '$1').replace(/ /g, '')).join()) === 'Kumar,9876543210,Perundurai' && !n('answer'), await app(() => ['bkName', 'bkPhone', 'bkVillage'].map((i) => document.getElementById(i).value)));
    await tap('Tomorrow'); await tap('#bkSave'); await wait(600);
    const [b] = await list();
    check('R5 a normal booking, with the place; the request is answered', b?.name === 'Kumar' && b.loc?.lat === 11.27512 && last('answer')?.p_state === 'yes' && last('answer').p_booking === b.id && !/New bore, this month/.test(await top()), [b, last('answer')]);
    await app((id) => document.querySelector(`.bk-row[data-id="${id}"] .bk-row-b`).click(), b.id); await wait(300);
    check('R6 the booking opens the map', /Place on the map The customer sent it Open/.test(await top()) && await app(() => /query=11\.27512,77\.58/.test(document.getElementById('bkMap').href)), await top());
    await shot('8-booking'); await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(300);
    await app(() => document.querySelector('.bk-req[data-id=r2] .bk-two .bk-btn:last-child').click()); await wait(300);
    check('R7 No asks once', /Say no to Selvi.*take it off the list.*block this number/.test(await top()), await top());
    await shot('9-no');
    await tap('#bkNo'); await wait(500);
    check('R8 taken off', last('answer').p_state === 'no' && last('answer').p_id === 'r2' && !/Selvi/.test(await top()));
    await app(() => document.querySelector('.bk-req .bk-two .bk-btn:last-child').click()); await wait(300); await tap('#bkBlock'); await wait(500);
    check('R9 blocked; the list is empty', last('answer').p_state === 'block' && !/Requests/.test(await top()), await top());
});
await step('no signal, and the other people', async () => {
    rows = [{ id: 'r9', name: 'Velu', phone: '9876543211', village: 'Karur', lat: null, lng: null, job: 'new', when: 'week', at: NOW }];
    await closeSheets(); await as('owner'); await wait(4500); await openTile('Bookings'); await wait(300);
    check('N1 after opening the app again', /Velu Karur/.test(await top()), await top());
    const before = n('answer');
    await app(() => Object.defineProperty(navigator, 'onLine', { value: false, configurable: true }));
    await app(() => document.querySelector('.bk-req .bk-two .bk-btn:last-child').click()); await wait(200); await tap('#bkNo'); await wait(400);
    check('N2 No without signal: off the list, the server hears it later', n('answer') === before && !/Velu Karur/.test(await top()), [n('answer') - before, await top()]);
    await app(() => { Object.defineProperty(navigator, 'onLine', { value: true, configurable: true }); window.dispatchEvent(new Event('online')); }); await wait(5600);
    await app(() => window.dispatchEvent(new Event('online'))); await wait(600);
    check('N3 told when the signal is back', n('answer') === before + 1, n('answer') - before);
    rows = [{ id: 'r10', name: 'Ravi', phone: '9876543212', village: 'Salem', lat: null, lng: null, job: 'new', when: 'week', at: NOW }];
    await closeSheets(); await as('manager'); await openTile('Bookings');
    const k = n('requests'); await wait(4300);
    check('N4 a manager: no requests, no link', !/Ravi|booking link/.test(await top()) && n('requests') === k, await top());
    await closeSheets(); await as('office', { perms: { bills: true } }); await wait(4300); await openTile('Bookings'); await wait(300);
    check('N5 office staff who make bills answer too; the link is the owner’s', /Ravi Salem/.test(await top()) && !/Your booking link/.test(await top()), await top());
});
await finish();
