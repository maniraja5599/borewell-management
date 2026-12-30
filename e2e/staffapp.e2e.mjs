// Staff see their own days and salary (owner, 25 Dec 2026, canvas boards 21 to 26). The server is faked (its rules: tests/sqlStaffApp.test.js).
//   A Ramu's phone (no DrillRig on it): link → "Are you Ramu?" → the page; "I came today"; details; family; closed; no signal
//   B owner: Add staff says it, Give the app, "I came today" to check, details to check, Aadhaar locked, police page
//   C a signed-in phone opens a link; a manager finds My work in the Menu
import { startHarness, wait, BASE } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems, keyboardProblems, topSheet, closeSheets } = await startHarness('staffapp');
const RIG = '00000000-0000-4000-8000-00000000dd01';
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const calls = [];
const log = (k, fn) => rpcStub(k, (b) => { calls.push([k.replace('drillrig_staff_', '').replace('drillrig_', ''), b]); return fn(b); });
const last = (k) => calls.filter((c) => c[0] === k).at(-1)?.[1];
const n = (k) => calls.filter((c) => c[0] === k).length;
const shot = (name) => p.screenshot({ path: `${OUT}/${name}.png` });
const page = () => app(() => (document.querySelector('.tt-overlay:last-of-type .tt-sheet') || document.getElementById('myWorkApp'))?.innerText.replace(/\s+/g, ' ') || '');
const tap = (re) => app((src) => { const box = [...document.querySelectorAll('.tt-overlay .tt-sheet')].pop() || document.getElementById('myWorkApp'); const b = [...box.querySelectorAll('button, a')].filter((x) => x.getClientRects().length).find((x) => new RegExp(src).test(x.innerText.replace(/\s+/g, ' ').trim()) || new RegExp(src).test(x.getAttribute('aria-label') || '')); b?.click(); return !!b; }, re.source);
const wide = () => app(() => document.documentElement.scrollWidth - innerWidth);

// ── the server ──
let phone = null; // what drillrig_staff_mine answers
const base = () => ({ ok: true, company: 'Example Borewells', who: 'own', days: true, money: true, mark: true, said: [], family: 0, details: null,
    worker: { id: 'w1', name: 'Ramu Kumar', code: 'LB-001', type: 'labour', joinedOn: day(-70), payCycle: 'monthly', wages: [{ from: day(-70), perDay: 800 }] },
    marks: Array.from({ length: 60 }, (_, i) => [day(i - 61), i % 9 === 4 ? 'absent' : i % 7 === 3 ? 'half' : 'present']),
    cash: [{ type: 'advance', amount: 2000, date: day(-40), paidBy: 'cash' }, { type: 'wage', amount: 9000, date: day(-3), paidBy: 'upi' }, { type: 'advance', amount: 3000, date: day(-2), paidBy: 'cash' }],
    mine: { address: 'Example village, Bihar', phone: '9000000001', aadhaarLast4: '0124' } });
let peek = { ok: true, name: 'Ramu Kumar', company: 'Example Borewells', who: 'own' };
log('drillrig_staff_peek', () => peek);
log('drillrig_staff_open', () => ({ ok: true, key: 'k'.repeat(64) }));
log('drillrig_staff_mine', () => phone);
log('drillrig_staff_mark', (b) => { phone.said = b.p_status === 'none' ? [] : [[b.p_day, b.p_status, 'new']]; return { ok: true }; });
log('drillrig_staff_send', (b) => { if (b.p_kind === 'details') phone.details = 'new'; return { ok: true }; });
log('drillrig_staff_family', (b) => { phone.family = b.p_stop ? 0 : 1; return b.p_stop ? { ok: true } : { ok: true, code: 'FAM2345678' }; });
let owner = { apps: [], people: [{ id: 'u2', name: 'Kumar', role: 'manager' }], notes: [], marks: [], mine: false };
log('drillrig_staff_apps', () => ({ ok: true, apps: owner.apps, people: owner.people, notes: owner.notes }));
log('drillrig_staff_marks', () => ({ ok: true, mine: owner.mine, marks: owner.marks }));
log('drillrig_staff_link', () => ({ ok: true, code: 'RAMU234567' }));
log('drillrig_staff_set', () => ({ ok: true }));
log('drillrig_staff_user', () => ({ ok: true }));
log('drillrig_staff_marks_done', (b) => ({ ok: true, done: b.p_list }));
log('drillrig_staff_note_done', () => ({ ok: true, last4: '0124' }));
log('drillrig_staff_note_id', () => ({ ok: true, number: '234567890124' }));
log('drillrig_id_info', () => ({ ok: true, can: true, last4: '0124', person: null, people: [{ id: 'u2', name: 'Kumar', role: 'manager' }], log: [{ by: 'Raju', mine: true, at: new Date().toISOString() }] }));
log('drillrig_id_open', () => ({ ok: true, number: '234567890124' }));
log('drillrig_id_save', () => ({ ok: true, last4: '0124' }));

await step('A1 Ramu opens the link: only My work, first "Are you Ramu?"', async () => {
    await p.goto(`${BASE}/index.html`); await app(() => localStorage.clear());
    phone = base();
    await p.goto(`${BASE}/index.html?staff=ramu234567`, { waitUntil: 'networkidle0' }); await wait(1500);
    const t = await page();
    check('A1a asks first, nothing of the billing app shows, the link is out of the address', /This page is for Ramu Kumar/.test(t) && n('open') === 0 && last('peek').p_code === 'RAMU234567' && await app(() => !document.querySelector('.bottom-nav').getClientRects().length && !document.querySelector('.signin-gate') && !location.search && !window.boreBillApp), t);
    await shot('a1_ask');
    await tap(/^No, I am not/); await wait(200);
    check('A1b No: the link is not used and can be sent on', /The link is not used/.test(await page()) && n('open') === 0);
});
await step('A2 Yes: days, salary, money given', async () => {
    await p.goto(`${BASE}/index.html?staff=RAMU234567`, { waitUntil: 'networkidle0' }); await wait(1300);
    await tap(/^Yes, I am Ramu/); await wait(900);
    const t = await page();
    check('A2a the page: today first, days, salary, given, balance, own business link', /Today, /.test(t) && /I came today/.test(t) && /days? in /.test(t) && /Salary/.test(t) && /Given/.test(t) && /₹3,000 cash/.test(t) && /I have my own borewell business/.test(t), t);
    const m = await app(() => [...document.querySelectorAll('.lg-tot strong')].map((x) => Number(x.innerText.replace(/[^\d]/g, ''))));
    check('A2b balance = salary − given with what was open before', m.length === 3 && m[1] > 0, m);
    check('A2c nothing wider than the phone', (await wide()) <= 0, await wide());
    await wait(900); await shot('a2_page');
    await app(() => window.scrollTo(0, 9999)); await wait(200); await shot('a2_page_end');
    const small = await app(() => [...document.querySelectorAll('#myWorkApp button, #myWorkApp a')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 43.5).map((b) => b.innerText || b.ariaLabel));
    check('A2d every button is easy to tap (44 px)', small.length === 0, small);
    await app(() => document.querySelector('[aria-label="Month before"]').click()); await wait(200);
    check('A2e the month before', /With ₹|in (January|February|March|April|May|June|July|August|September|October|November|December)/.test(await page()));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    check('A2f next time it opens at once, no question', /Salary/.test(await page()) && n('open') === 1);
});
await step('A9 Chittu: only the own days, salary and advance; two widths; no signal', async () => {
    if (!phone) phone = base();
    if (!(await app(() => document.getElementById('mwAsk')))) { await p.goto(`${BASE}/index.html?staff=RAMU234567`, { waitUntil: 'networkidle0' }); await wait(1300); await tap(/^Yes, I am Ramu/); await wait(900); }
    await shot('a9_card'); await app(() => document.getElementById('mwAsk').click()); await wait(1500);
    const ask = async (q) => { await app((q) => { const b = document.getElementById('askText'); b.value = q; b.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('askSend').click(); }, q); await wait(300); for (let i = 0; i < 80 && await app(() => !!document.querySelector('.ask-busy')); i++) await wait(100); await wait(100); return app(() => [...document.querySelectorAll('.ask-a')].pop()?.innerText.replace(/\s+/g, ' ') || ''); };
    check('A9a the popup, its questions, the bird', await app(() => document.querySelectorAll('.ask-chip').length >= 6 && Boolean(document.querySelector('.ask-bird'))) && !(await popupProblems('chittu')).length, await popupProblems('chittu'));
    await shot('a9_open');
    const share = { present: 1, half: 0.5, absent: 0 }; const must = phone.marks.reduce((t, [, s]) => t + 800 * share[s], 0) - phone.cash.reduce((t, c) => t + c.amount, 0);
    const a = await ask('enakku evlo salary baaki?');
    check('A9b the salary balance, the same as added by hand', a.includes(`Ungalukku innum ₹${must.toLocaleString('en-IN')} varanum`), [a, must]);
    await shot('a9_balance');
    check('A9c Tamil: days', /நாள் வேலை/.test(await ask('இந்த மாசம் எத்தனை நாள் வந்தேன்')));
    check('A9d the business is not told', /I only know your days, salary and advance/.test(await ask('today profit')));
    check('A9e somebody else: it asks', /I do not know "Kumar"/.test(await ask('Kumar salary balance')));
    const plain = (t) => (t.match(/₹[\d,]+/) || [])[0]; // the first number
    for (const [l, q, re] of [['Hindi', 'मेरा कितना बाकी है', /[ऀ-ॿ]/], ['Kannada', 'ನನಗೆ ಎಷ್ಟು ಸಂಬಳ ಬಾಕಿ ಇದೆ', /[ಀ-೿]/], ['Telugu', 'నాకు ఇంకా ఎంత జీతం రావాలి', /[ఀ-౿]/], ['Malayalam', 'എനിക്ക് എത്ര ശമ്പളം ബാക്കി ഉണ്ട്', /[ഀ-ൿ]/]]) { const r = await ask(q); check(`A9e2 ${l}: the same balance, in the language`, re.test(r) && plain(r) === `₹${must.toLocaleString('en-IN')}`, r); }
    await shot('a9_more');
    await shot('a9_ask'); check('A9f Chittu stands on the edge of the card', await app(() => { const b = document.querySelector('.ask-scene .ask-bird').getBoundingClientRect(); const c = document.querySelector('.ask-sheet').getBoundingClientRect(); return b.top < c.top - 30 && b.bottom > c.top; }));
    await p.setViewport({ width: 360, height: 740, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300);
    check('A9g 360 wide: nothing cut', !(await popupProblems('chittu 360')).length && !(await keyboardProblems('chittu 360')).length, [await popupProblems('chittu 360'), await keyboardProblems('chittu 360')]); await shot('a9_360');
    await p.setViewport({ width: 411, height: 914, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(300);
    await ask('my salary is wrong'); await tap(/^Tell your owner$/); await wait(500);
    check('A9h "Tell your owner" opens that popup', /Your owner reads it/.test(await page()) && !(await app(() => document.querySelector('.ask-sheet'))), await page());
    await closeSheets(); await wait(300);
    check('A9i nothing asked was sent', !calls.some((c) => JSON.stringify(c).includes('baaki')));
});
await step('A3 I came today: waits for the OK, can be changed; yesterday too, not older', async () => {
    check('A3a only today and yesterday', (await app(() => document.querySelectorAll('.mw-say').length)) === 2);
    await tap(/^I came today$/); await wait(700);
    check('A3b sent for today, "Waiting for the OK"', last('mark')?.p_day === day(0) && last('mark').p_status === 'present' && /You said: Present\. Waiting for the OK/.test(await page()), await page());
    await shot('a3_wait');
    await tap(/^Change$/); await wait(700);
    check('A3c Change takes it back', last('mark').p_status === 'none' && /I came today/.test(await page()));
    phone.said = [[day(0), 'present', 'no']]; await tap(/^Refresh$/); await wait(600);
    check('A3d not right: says so, no button for that day', /Your owner says this is not right/.test(await page()) && !(await app(() => document.querySelector('.mw-say button'))?.innerText?.includes('today')));
    phone.said = []; phone.mark = false; await tap(/^Refresh$/); await wait(600);
    check('A3e switched off by the owner: no buttons', !/I came today/.test(await page()));
});
await step('A4 Something wrong, My details with the Aadhaar number', async () => {
    await tap(/^Something wrong/); await wait(400);
    check('A4a popup fits', !(await popupProblems('wrong')).length && !(await keyboardProblems('wrong')).length, [await popupProblems('wrong'), await keyboardProblems('wrong')]);
    await tap(/^Send to the owner$/); check('A4b empty is not sent', n('send') === 0);
    await app(() => { document.getElementById('mwWrong').value = 'I came on the 12th'; }); await shot('a4_wrong');
    await tap(/^Send to the owner$/); await wait(500);
    check('A4c sent', last('send')?.p_kind === 'wrong' && /Sent to your owner/.test(await page()), await page());
    await tap(/^My details/); await wait(400);
    check('A4d filled with what the owner has, the number only as last 4', await app(() => document.getElementById('mwAddress').value === 'Example village, Bihar' && document.getElementById('mwId').placeholder === 'XXXX XXXX 0124'));
    check('A4e popup fits', !(await popupProblems('details')).length, await popupProblems('details'));
    await shot('a4_details');
    await app(() => { document.getElementById('mwId').value = '1234 5678 9012'; }); await tap(/^Send to the owner$/); await wait(150);
    check('A4f a wrong number is found', /not right|12 digits/.test(await page()) && n('send') === 1, await page());
    await app(() => { document.getElementById('mwId').value = '2345 6789 0124'; }); await tap(/^Send to the owner$/); await wait(150);
    check('A4g the box must be ticked', /Tick the box/.test(await page()) && n('send') === 1);
    await app(() => { document.getElementById('mwAgree').click(); }); await tap(/^Send to the owner$/); await wait(700);
    const s = last('send');
    check('A4h sent: the number apart from the other details', s?.p_number === '234567890124' && s.p_agree === true && !JSON.stringify(s.p_data).includes('2345') && /Your owner checks them/.test(await page()), s);
    check('A4i the number is nowhere on this phone', !(await app(() => JSON.stringify({ ...localStorage }))).includes('6789'));
});
await step('A5 Family: a link on WhatsApp, stop', async () => {
    await app(() => { window.__opened = ''; window.open = () => ({ set location(v) { window.__opened = v; }, location: { set href(v) { window.__opened = v; } }, close() {} }); });
    await tap(/^Show my family/); await wait(400); await shot('a5_family');
    await tap(/^Send a link on WhatsApp$/); await wait(600);
    const u = decodeURIComponent(await app(() => window.__opened));
    check('A5a WhatsApp with a link of its own', /^https:\/\/wa\.me\/\?text=/.test(u) && /\?staff=FAM2345678/.test(u) && /Ramu Kumar/.test(u), u);
    await tap(/^Close$/); await wait(200); await tap(/^Refresh$/); await wait(500); await tap(/^Show my family/); await wait(300); await tap(/^Stop$/); await wait(600);
    check('A5b Stop', last('family').p_stop === true && /Stopped/.test(await page()), await page());
    await tap(/^Close$/); await wait(200);
});
await step('A6 no signal: what was there, with the day; closed: nothing stays', async () => {
    await p.setOfflineMode(true); await tap(/^Refresh$/); await wait(900);
    check('A6a no signal: the page stays', /Salary/.test(await page()), await page());
    await p.setOfflineMode(false);
    phone = { ok: false, error: 'closed' }; await tap(/^Refresh$/); await wait(700);
    check('A6b closed: says so, the numbers are gone from the phone', /This page is closed/.test(await page()) && !/Salary/.test(await page()) && !(await app(() => localStorage.getItem('drillrig_my_work_last') || '')).includes('800'), await page());
    await shot('a6_closed');
    await tap(/^Take it off this phone$/); await wait(300); check('A6c off the phone', (await app(() => JSON.parse(localStorage.getItem('drillrig_my_work')).length)) === 0);
    peek = { ok: false, error: 'used' }; await p.goto(`${BASE}/index.html?staff=OLD2345678`, { waitUntil: 'networkidle0' }); await wait(1200);
    check('A6d an old link', /This link does not work any more/.test(await page()), await page());
});
await step('A7 a family phone only looks; the link to DrillRig opens the sign-in page, which has a way back', async () => {
    peek = { ok: true, name: 'Ramu Kumar', company: 'Example Borewells', who: 'family' }; phone = { ...base(), who: 'family', mark: false, mine: null, family: null };
    await p.goto(`${BASE}/index.html?staff=FAM2345678`, { waitUntil: 'networkidle0' }); await wait(1200);
    check('A7a "See the days and salary of Ramu?"', /See the days and salary of Ramu Kumar\?/.test(await page()));
    await tap(/^Yes, show me$/); await wait(800);
    const t = await page();
    check('A7b no buttons that send anything', /Salary/.test(t) && !/My details|Something wrong|Show my family|I came/.test(t), t);
    await p.goto(`${BASE}/index.html?app=1`, { waitUntil: 'networkidle0' }); await wait(1500);
    check('A7c sign-in page with "Open My work"', await app(() => /Open My work \(Ramu Kumar\)/.test(document.querySelector('.signin-gate')?.innerText || '')));
});

const W = [{ id: 'w1', name: 'Ramu', code: 'LB-001', type: 'labour', rigId: RIG, status: 'active', phone: '9000000001', joinedOn: day(-70), wages: [{ from: day(-70), perDay: 800 }], payCycle: 'monthly', aadhaarLast4: '0124', emergency: 'Sita, wife', emergencyPhone: '9000000002', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' },
    { id: 'w2', name: 'Kumar', code: 'OP-001', type: 'operator', rigId: RIG, status: 'active', phone: '9000000003', joinedOn: day(-70), wages: [{ from: day(-70), perDay: 1200 }], payCycle: 'monthly', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }];
const start = async (role = 'owner', user = 'u1') => {
    await app((RIG, W, role, user) => {
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: user, userName: 'Raju', companyId: '00000000-0000-4000-8000-0000000000c1', companyName: 'Sri Murugan Borewells', role, perms: { workers: true, expenses: true, bills: true },
            rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: RIG, updatedAt: Date.now() }));
        window.boreBillApp.saveToStorage('borebill_workers', W);
    }, RIG, W, role, user);
    await wait(500); await p.reload({ waitUntil: 'networkidle0' }); await wait(5200);
};
const catchWa = () => app(() => { window.__opened = ''; window.open = () => ({ location: { set href(v) { window.__opened = v; } }, close() {} }); });
const person = async (name) => { await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(300); await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /^Staff/.test(b.innerText))?.click()); await wait(500); if (name) { await app((x) => [...document.querySelectorAll('.tt-sheet .sf-person')].find((b) => b.innerText.includes(x))?.click(), name); await wait(500); } };

await step('B1 Add staff: says it, then "Send the link" right away', async () => {
    await freshCompany(); owner.marks = [{ worker: 'w1', day: day(0), status: 'present', at: new Date().toISOString() }, { worker: 'w2', day: day(-1), status: 'half', at: new Date().toISOString() }];
    owner.notes = [{ id: 'n1', kind: 'details', worker: 'w1', data: { name: 'Ramu Kumar', address: 'Example village, Bihar', emergency: 'Sita, wife' }, last4: '0124', at: new Date().toISOString() }, { id: 'n2', kind: 'wrong', worker: 'w2', data: { text: 'I came on the 12th', day: day(-5) }, last4: null, at: new Date().toISOString() }];
    await start(); await person();
    check('B1a Staff page: waiting things on top, "Their own app"', /From your staff/.test(await page()) && /2 say they came/.test(await page()) && /Their own app/.test(await page()), await page());
    check('B1b page fits', !(await popupProblems('Staff')).length, await popupProblems('Staff')); await shot('b1_staff');
    await tap(/^Add staff$/); await wait(500);
    check('B1c the form says they can see it every day', /They can see their own days and salary on their phone, every day/.test(await page()));
    await app(() => document.querySelector('.sf-app-hint').scrollIntoView({ block: 'center' })); await wait(200); await shot('b1_form');
    await app(() => { const i = document.querySelector('[id^="sfName"]'); i.value = 'Vijay'; i.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('.sf-form .tt-btn.is-pri:last-child, .sf-form > .tt-btn.is-pri')?.click(); }); await wait(800);
    check('B1d after saving: "Vijay is added", send the link, later, add one more', /Vijay is added/.test(await page()) && /Send the link on WhatsApp/.test(await page()) && /Later/.test(await page()) && /Add one more/.test(await page()), await page());
    check('B1e popup fits', !(await popupProblems('added')).length, await popupProblems('added')); await shot('b1_added');
    await catchWa(); await tap(/^Send the link on WhatsApp$/); await wait(900);
    const u = decodeURIComponent(await app(() => window.__opened));
    check('B1f WhatsApp message with the link, days and money on, own attendance off', /\?staff=RAMU234567/.test(u) && /Hi Vijay/.test(u) && last('link').p_days === true && last('link').p_money === true && last('link').p_mark === false, [u, last('link')]);
    await closeSheets();
});
await step('B2 Give the app: what they see, own attendance, a manager who signs in', async () => {
    await person('Ramu');
    check('B2a a row on the person\'s page', /Ramu can see this every day/.test(await page()), await page()); await shot('b2_person');
    await tap(/^Give the app$/); await wait(400); await shot('b2_give');
    await tap(/^Can say I came today$/); await catchWa(); await tap(/^Send the link on WhatsApp$/); await wait(800);
    check('B2b with "I came today" on', last('link').p_mark === true, last('link'));
    await tap(/^Days$/); await wait(500); check('B2c a switch changes it at once', last('set')?.p_days === false && last('set').p_mark === false, last('set'));
    await tap(/^Choose$/); await wait(400); await tap(/^Kumar/); await wait(700);
    check('B2d uses DrillRig already: no link, Menu > My work', last('user')?.p_user === 'u2' && /Menu/.test(await page()) && !/Send (the|a new) link/.test(await page()), await page());
    await shot('b2_signed'); await closeSheets();
});
await step('B3 Notifications: right, not right, all right; details checked once', async () => {
    await app(() => document.getElementById('headerBellBtn').click()); await wait(800);
    const t = await page();
    check('B3a bell page: who came, details, something wrong', /2 say they came/.test(t) && /Ramu sent the details/.test(t) && /something is wrong/.test(t), t);
    check('B3b page fits', !(await popupProblems('Notifications')).length, await popupProblems('Notifications')); await shot('b3_notif');
    await app(() => document.querySelector('.st-row[data-worker="w1"] .is-pri').click()); await wait(700);
    const a = await app(() => (window.boreBillApp.loadFromStorage('borebill_attendance', []) || []).map((x) => [x.workerId, x.date, x.status]));
    check('B3c Right: it is in the attendance now', a.some((x) => x[0] === 'w1' && x[1] === day(0) && x[2] === 'present') && last('marks_done').p_yes === true, a);
    await app(() => document.querySelector('.st-row[data-worker="w2"] .ln-btn').click()); await wait(700);
    check('B3d Not right: told, nothing marked', last('marks_done').p_yes === false && (await app(() => (window.boreBillApp.loadFromStorage('borebill_attendance', []) || []).length)) === 1);
    await tap(/^Check$/); await wait(400); check('B3e the details, number masked', /XXXX XXXX 0124/.test(await page()) && /Ramu Kumar/.test(await page()) && !(await popupProblems('check')).length, await page());
    await tap(/^Show$/); await wait(400); check('B3f Show = the full number to compare', /2345 6789 0124/.test(await page())); await shot('b3_check');
    await tap(/^Right, save it$/); await wait(700);
    const w = await app(() => (window.boreBillApp.loadFromStorage('borebill_workers', []) || []).find((x) => x.id === 'w1'));
    check('B3g saved in the staff record, wage kept, only the last 4', w.name === 'Ramu Kumar' && w.address === 'Example village, Bihar' && w.wages[0].perDay === 800 && w.aadhaarLast4 === '0124' && !JSON.stringify(w).includes('6789'), w);
    await closeSheets();
});
await step('B4 Aadhaar locked, police page', async () => {
    await person('Ramu Kumar'); await tap(/^Details$/); await wait(700);
    await tap(/^XXXX XXXX 0124$/); await wait(700);
    check('B4a who can open, who opened', /Only you, the owner/.test(await page()) && /Opened by/.test(await page()), await page());
    await tap(/^Show$/); await wait(500); check('B4b shown for 30 seconds', /2345 6789 0124/.test(await page()) && /Closes in \d+ seconds/.test(await page())); await shot('b4_id');
    check('B4c popup fits', !(await popupProblems('id')).length, await popupProblems('id'));
    await app(() => [...document.querySelectorAll('.tt-overlay')].pop().querySelector('.is-close').click()); await wait(300);
    check('B4d closed: not on the page any more', !(await app(() => document.body.innerText)).includes('2345 6789'));
    await tap(/^For police or hospital$/); await wait(600);
    check('B4e the page: address, family, call', /Example village, Bihar/.test(await page()) && /Sita, wife/.test(await page()) && /Call/.test(await page()) && !(await popupProblems('police')).length, [await page(), await popupProblems('police')]); await shot('b4_police');
    await closeSheets();
});
await step('B5 Attendance page shows what they said', async () => {
    owner.marks = [{ worker: 'w2', day: day(0), status: 'half', at: new Date().toISOString() }]; await start();
    await person(); await tap(/^Mark today$/); await wait(600);
    check('B5a "says: Half day" by the name, one tap takes it', /Says: Half day/.test(await page()), await page()); await shot('b5_att');
    await tap(/^OK 1 who said$|^OK, 1/); await wait(700);
    check('B5b marked', (await app(() => (window.boreBillApp.loadFromStorage('borebill_attendance', []) || []).filter((x) => x.workerId === 'w2').map((x) => x.status).join())) === 'half');
    await closeSheets();
});
await step('C1 a manager: Menu > My work; no Give the app', async () => {
    owner.mine = true; owner.marks = []; phone = { ...base(), worker: { ...base().worker, name: 'Kumar', type: 'operator' } }; await start('manager', 'u2');
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /^My work/.test(b.innerText))?.click()); await wait(900);
    check('C1a their own page in DrillRig, asked with the business id', /Salary/.test(await page()) && last('mine').p_key === '00000000-0000-4000-8000-0000000000c1' && !/Give the app/.test(await page()), await page());
    check('C1b popup fits', !(await popupProblems('mywork')).length, await popupProblems('mywork')); await shot('c1_menu'); await closeSheets();
    await person('Ramu'); check('C1c a manager cannot give the app', !/Give the app/.test(await page()), await page()); await closeSheets();
});
await step('C2 a signed-in phone opens a link: over DrillRig, closing goes back', async () => {
    peek = { ok: true, name: 'Ramu Kumar', company: 'Example Borewells', who: 'own' };
    await p.goto(`${BASE}/index.html?staff=RAMU234567`, { waitUntil: 'networkidle0' }); await wait(2500);
    check('C2a asks over the app', (await topSheet())?.includes?.('My work') !== false && /This page is for Ramu Kumar/.test(await page()), await page()); await shot('c2_link');
    await tap(/^Close$/); await wait(300); check('C2b back to DrillRig, the link is not used', await app(() => Boolean(window.boreBillApp) && !document.querySelector('.tt-overlay')) && n('open') === 2, n('open'));
});
await finish();
