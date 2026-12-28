// Home = Dashboard (owner 19 Dec 2026: N2 bar, Home after the first bill, bottom bar Home · Bills ·
// + New Bill · Rates · Menu, Customers as a Menu tile). v4 (28 Dec 2026, "Money first"): cash with each person on top,
// To collect | To pay, the month, stock with rings (look A "Calm"), a manager's Google picture; H10 the money cards, H11 a manager's Home.
//   npm run build && npx vite preview --port 4173   then   node e2e/home.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, typeInto, rpcStub } = await startHarness('home');

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const now = new Date();
const M = ymd(now).slice(0, 7);
const ago = (n) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
const active = () => app(() => document.querySelector('.tab-panel.active')?.id);
const navOn = () => app(() => document.querySelector('.b-nav-item.active')?.dataset.tab);
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const homeOn = async () => { await app(() => localStorage.removeItem('drillrig_home_start_off')); await p.reload({ waitUntil: 'networkidle0' }); await wait(1200); };
const ask = (re) => app((src) => { const b = [...document.querySelectorAll('#tab-home .hm-bal-r, #tab-home .hm-more, #tab-home .hm-st-b, #tab-home .hm-due')].find((x) => new RegExp(src, 'i').test(x.innerText.trim())); b?.click(); return !!b; }, re.source);

await step('H1 new business (no bill yet): the app opens on New Bill, not Home', async () => {
    await freshCompany();
    await homeOn();
    check('H1 opens on New Bill', await active() === 'tab-bill', await active());
    const nav = await app(() => [...document.querySelectorAll('.bottom-nav .b-nav-item')].map((b) => b.querySelector('.b-nav-label')?.textContent.trim()));
    check('H1b bottom bar: Home · Bills · New Bill · Expenses · Menu (no Customers)', JSON.stringify(nav) === JSON.stringify(['Home', 'Bills', 'New Bill', 'Expenses', 'Menu']), nav);
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300);
    const t = await app(() => document.getElementById('tab-home').innerText);
    check('H1c Home before the first bill: only "Make your first bill" + New Bill', /Make your first bill/.test(t) && /New Bill/.test(t) && !/To collect/i.test(t), t);
});

await step('H2 after bills: the app opens on Home', async () => {
    await app((M, d) => {
        const a = window.boreBillApp;
        const bill = (id, day, total, paid, name, phone, ft) => ({ id, billNo: id, billDate: day, createdAt: `${day}T10:00:00Z`, custName: name, custPhone: phone,
            snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: ft }, payments: paid ? [{ id: `p${id}`, amount: paid, date: day, mode: 'cash' }] : [] });
        a.history = [bill('SM-1', d.old, 85000, 0, 'Murugan', '+91 9842712345', 500), bill('SM-2', d.mid, 70000, 8000, 'Selvi', '', 450),
            bill('SM-3', `${M}-01`, 60000, 60000, 'Ravi', '', 600), bill('SM-4', `${M}-01`, 40000, 0, 'Kumar', '+91 9876543210', 400)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_cash', [
            { id: 'c1', type: 'diesel', amount: 18000, litres: 190, date: `${M}-01`, createdAt: 'x', updatedAt: 'x' },
            { id: 'c2', type: 'expense', category: 'food', amount: 2000, date: `${M}-01`, createdAt: 'x', updatedAt: 'x' }
        ]);
    }, M, { old: ago(100), mid: ago(45) });
    await homeOn();
    check('H2 opens on Home, Home lit in the bottom bar', await active() === 'tab-home' && await navOn() === 'tab-home', { tab: await active(), nav: await navOn() });
    const t = await app(() => document.getElementById('tab-home').innerText.replace(/\s+/g, ' '));
    check('H2b To collect ₹1,87,000, 3 customers, 1 over 90 days; next to it To pay', /To collect ₹1,87,000 3 customers, 1 over 90 days › To pay ₹0 Nothing now ›/.test(t), t.slice(0, 400));
    check('H2c the month: Got ₹60,000, Spent ₹20,000, Balance ₹40,000, Billed ₹1,00,000', /Balance ₹40,000 Got ₹60,000 Spent ₹20,000/.test(t) && /Billed ₹1,00,000, 2 bores/.test(t), t);
    check('H2e Stock and tools: only what was counted (diesel); no question sentences, no second New Bill button', /Stock and tools All › 190 L Diesel, \w{3}/.test(t) && !/Pipes|Bit |Hammer|New Bill/.test(t) && !/Who owes|Where did money go|How much work/.test(t), t);
    const ch = await app(() => ({ m: document.querySelectorAll('#tab-home .hm-ch-m').length, on: document.querySelector('#tab-home .hm-ch-m.is-on')?.getAttribute('aria-label'), h: [...document.querySelectorAll('#tab-home .hm-ch-m.is-on i')].map((i) => Math.round(i.getBoundingClientRect().height)) }));
    check('H2f chart: from the first month with money to this one, this one bold with Got and Spent bars', ch.m >= 2 && ch.m <= 3 && /Got ₹60,000, Spent ₹20,000/.test(ch.on) && ch.h.length === 2 && ch.h[0] > ch.h[1] && ch.h[1] > 5, ch);
    check('H2h Today card; two oldest dues with Call', /TODAY/i.test(t) && await app(() => [...document.querySelectorAll('#tab-home .hm-olds .hm-row strong')].map((x) => x.textContent).join()) === 'Murugan,Selvi' && await app(() => document.querySelector('#tab-home .hm-olds .hm-call')?.getAttribute('href')) === 'tel:+919842712345', t.slice(0, 300));
    const note = await app(() => ({ bar: document.querySelector('#tab-home .hm-note')?.innerText || '', bell: document.querySelector('#headerBellBtn .hb-count')?.textContent, ids: [...document.querySelectorAll('#remindersBox [id]')].filter((c) => !c.hidden).map((c) => c.id) }));
    check('H2g N2 bar on top = the reminder the bell counts', !!note.bar && note.bell === '1', note);
    await p.screenshot({ path: `${OUT}/home-411.png` });
});

await step('H3 See: who owes, oldest first, Call', async () => {
    await ask(/To collect/i); await wait(400);
    const t = await top();
    const rows = await app(() => [...document.querySelectorAll('.tt-sheet .hm-row strong')].map((x) => x.textContent));
    const call = await app(() => document.querySelector('.tt-sheet .hm-call')?.getAttribute('href'));
    check('H3 Who owes: Murugan (oldest) first, then Selvi, Kumar; aging chips; Call → tel:', rows.join() === 'Murugan,Selvi,Kumar' && /90\+ days ₹85K/.test(t) && /31–90 days ₹62K/.test(t) && call === 'tel:+919842712345', { rows, call, t: t.slice(0, 300) });
    const probs = await popupProblems('To collect');
    check('H3b nothing overlapping', probs.length === 0, probs);
    await closeAll();
});

await step('H3c a customer who owes: their page, or their unpaid bills when not in the customer book', async () => {
    const row = (name) => app((n) => { const b = [...document.querySelectorAll('.tt-sheet .hm-row-tx')].find((x) => x.querySelector('strong')?.textContent === n); b?.click(); return !!b; }, name);
    // Bills was left on Quotations, today's only: the bill must still show.
    await app(() => { const a = window.boreBillApp; a.historyDocFilter = 'QUOTATION'; a.historyDatePreset = 'today'; a.historyPayFilter = 'paid'; });
    await ask(/To collect/i); await wait(400);
    await row('Murugan'); await wait(600);
    const s = await app(() => ({ tab: document.querySelector('.tab-panel.active')?.id, find: document.getElementById('historySearchInput').value, sum: document.getElementById('historyFilterSummary').textContent, list: document.getElementById('savedBillsList').innerText.replace(/\s+/g, ' '), sheets: document.querySelectorAll('.tt-sheet').length }));
    check('H3c not in the book: Bills with the name and Unpaid', s.tab === 'tab-history' && s.find === 'Murugan' && s.sum === '1 bill · Unpaid' && /SM-1/.test(s.list) && s.sheets === 0, s);
    await app(() => { const a = window.boreBillApp; a.customers = [{ id: 'cu1', name: 'Kumar', phone: '+91 9876543210', village: 'Salem' }]; const f = document.getElementById('historySearchInput'); f.value = ''; a.resetHistoryFilters(true); document.querySelector('.b-nav-item[data-tab="tab-home"]').click(); });
    await wait(400); await ask(/To collect/i); await wait(400);
    await row('Kumar'); await wait(600);
    const c = await app(() => ({ open: getComputedStyle(document.getElementById('custDetailModalOverlay')).display !== 'none', name: document.getElementById('cdmName').textContent, tab: document.querySelector('.tab-panel.active')?.id }));
    check('H3d in the book (found by the number): the customer page', c.open && c.name === 'Kumar' && c.tab === 'tab-home', c);
    await app(() => { window.boreBillApp.closeCustomerDetailModal?.(); document.getElementById('custDetailModalOverlay').style.display = 'none'; window.boreBillApp.customers = []; });
    await closeAll();
});

await step('H4 See: where money went, work, month by month', async () => {
    await ask(/Spent ₹/); await wait(400);
    let t = await top();
    check('H4 Spent ₹20,000: Diesel ₹18,000 · 90%', /₹20,000/.test(t) && /Diesel/.test(t) && /₹18,000 · 90%/.test(t), t.slice(0, 300));
    await closeAll();
    await ask(/^Billed/); await wait(400);
    t = await top();
    check('H4b this month: 2 bores, 1,000 ft, ₹100 per ft, diesel ₹18 per ft', /Bores\s*2/i.test(t) && /1,000 ft/.test(t) && /₹100/.test(t) && /₹18/.test(t), t.slice(0, 300));
    await closeAll();
    const tab = async (i) => { await app((n) => document.querySelectorAll('#tab-home .hm-tabs button')[n].click(), i); await wait(200); return app(() => document.querySelector('#tab-home .hm-mcard').innerText.replace(/\s+/g, ' ')); };
    t = await tab(1);
    check('H4c Feet: 1,000 ft this month, 2 bores, 500 ft on average', /Drilled 1,000 ft 2 bores Average 500 ft/.test(t) && /₹100 for each foot/.test(t), t);
    t = await tab(2);
    check('H4c2 Depth: no place in the bills yet → says what to do', /Write the place in your bills/.test(t), t);
    await app(() => { const a = window.boreBillApp; a.history.forEach((b, i) => { b.custLocation = i < 3 ? 'Rasipuram' : 'Mohanur'; }); a.renderHome(); }); await wait(200);
    t = await tab(2);
    check('H4c3 Depth by place from own bills', /Rasipuram 3 bores 517 ft Mohanur 1 bore 400 ft/.test(t), t);
    await p.screenshot({ path: `${OUT}/home-depth.png` });
    await tab(0);
    await app(() => [...document.querySelectorAll('#tab-home .hm-ch-m')].at(-2).click()); await wait(400);
    const month = await app(() => document.querySelector('#tab-home .hm-month strong')?.textContent);
    check('H4d tap last month → Home shows that month', !!month && !month.includes(String(new Date().toLocaleString('en', { month: 'short' }))), month);
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300);
});

await step('H4e Stock opens its pages', async () => {
    await ask(/Diesel/); await wait(500);
    const t = await top();
    check('H4e Diesel row → Diesel page', /Diesel/.test(t), t.slice(0, 120));
    await closeAll();
    await app(() => [...document.querySelectorAll('#tab-home .hm-stock .hm-hd-go')][0].click()); await wait(500);
    const h = await top();
    check('H4f All → the Stock page', /Stock/.test(h) && /Pipes/.test(h), h.slice(0, 120));
    await closeAll();
});

await step('H5 ◀ ▶ month; ▶ off on this month', async () => {
    const dis = await app(() => document.querySelector('#tab-home .hm-arrow[aria-label="Next month"]').disabled);
    await app(() => document.querySelector('#tab-home .hm-arrow[aria-label="Month before"]').click()); await wait(200);
    const t = await app(() => document.querySelector('#tab-home .hm-month strong').textContent);
    const en = await app(() => document.querySelector('#tab-home .hm-arrow[aria-label="Next month"]').disabled);
    check('H5 ▶ off now, ◀ goes back a month, then ▶ is on', dis === true && en === false && !!t, { dis, en, t });
});

await step('H6 Menu: Customers tile; Menu stays lit on Customers', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const ok = await app(() => { const b = [...document.querySelectorAll('.menu-tile')].find((x) => /^Customers/.test(x.innerText.trim())); b?.click(); return !!b; }); await wait(400);
    check('H6 Customers tile opens Customers, Menu lit', ok && await active() === 'tab-customers' && await navOn() === 'tab-brand', { ok, tab: await active(), nav: await navOn() });
});

await step('H7 the bottom bar opens Home (⊞ is the quick menu now: e2e/quick)', async () => {
    await app(() => document.querySelector('.b-nav-item[data-tab="tab-home"]').click()); await wait(400);
    check('H7 Home tab (no page change)', await active() === 'tab-home' && /index|\/$/.test(await p.url()), { tab: await active(), url: await p.url() });
});

await step('H8 a bill being typed: the app stays on New Bill', async () => {
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); }); await wait(300);
    await typeInto('totalDepth', 450); await wait(1200);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(1200);
    check('H8 opens New Bill (bill half typed)', await active() === 'tab-bill', { tab: await active(), dbg: await app(() => ({ d: window.boreBillApp.state.totalDepth, ip: window.boreBillApp.isBillFormInProgress?.(), ls: JSON.parse(localStorage.getItem('borebill_last_session') || '{}').totalDepth, keys: Object.keys(localStorage).filter((k) => /session/i.test(k)) })) });
    await app(() => { const i = document.getElementById('totalDepth'); i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(800);
});

await step('H9 same look on 360 / 411 / 430: nothing wider than the phone', async () => {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        await app(() => window.boreBillApp.switchTab('tab-home')); await wait(500);
        const bad = await app(() => [...document.querySelectorAll('#tab-home *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 5));
        const fit = await app(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
        check(`H9 ${w} px: fits`, fit && bad.length === 0, bad);
        await p.screenshot({ path: `${OUT}/home-${w}.png` });
    }
});

const as = async (role, rigs, more = {}, lists = {}) => {
    await app((a, l) => { localStorage.setItem('drillrig_access_v1', JSON.stringify(a)); for (const [k, v] of Object.entries(l)) window.boreBillApp.saveToStorage(k, v); }, accessOf(role, rigs, more), lists);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(300);
};
const home = () => app(() => document.getElementById('tab-home').innerText.replace(/\s+/g, ' '));
const asked = [];
p.on('request', (r) => { if (/googleusercontent|evil/.test(r.url())) asked.push(r.url()); });
const PIC = 'https://lh3.googleusercontent.com/a/ravi=s96-c';
await step('H10 the owner: who has the cash, what is to be paid', async () => {
    rpcStub('drillrig_team', () => ({ members: [{ user_id: 'u-m1', name: 'Ravi', role: 'manager', rig_ids: [], photo: PIC }, { user_id: 'u-m2', name: 'Kumar', role: 'manager', rig_ids: [], photo: 'https://evil.example/x.png' }] }));
    const E = (id, more) => ({ id, date: ago(0), createdAt: `${ago(0)}T05:00:00Z`, rigId: RIGS[0].id, paidBy: 'cash', holderId: 'u-m1', holderName: 'Ravi', ...more });
    await as('owner', RIGS.slice(0, 2), {}, {
        borebill_cash: [E('a', { type: 'in', from: 'owner', amount: 30000, date: ago(5) }), E('b', { type: 'expense', category: 'food', categoryLabel: 'Food', amount: 1200 }), E('c', { type: 'handover', to: 'owner', amount: 5000, date: ago(3), receivedAt: 'x' }), E('d', { type: 'handover', to: 'owner', amount: 4000 }),
            E('e', { type: 'diesel', litres: 100, amount: 0, dueAmount: 9200, payLater: true, bunk: 'IOC Mohanur', source: 'bunk', paidBy: null })],
        borebill_workers: [{ id: 'w1', name: 'Kumar', code: 'OP-001', type: 'operator', status: 'active', rigId: RIGS[0].id, wages: [{ from: '2026-01-01', perDay: 800 }], createdAt: '2026-01-01T00:00:00Z' }],
        borebill_attendance: [{ id: `att_w1_${ago(1)}`, workerId: 'w1', workerName: 'Kumar', date: ago(1), status: 'present', wage: 800, rigId: RIGS[0].id }]
    });
    await wait(600);
    let t = await home();
    check('H10 cash on top: Ravi with his rig and when he gave back', /Cash in hand now ₹23,800 Ra Ravi Rig 1, gave back today ₹23,800/.test(t), t.slice(0, 500));
    check('H10b "Ravi gave you ₹4,000"', /Ravi gave you ₹4,000 Received/.test(t), t.slice(0, 500));
    // The blocked picture ends with an error; on a busy computer that takes a moment.
    await p.waitForFunction(() => !document.querySelector('#tab-home .hm-cash-av img'), { timeout: 8000 }).catch(() => { /* the check below tells it */ });
    const face = await app(() => ({ now: document.querySelectorAll('#tab-home .hm-cash-av img').length, kept: JSON.parse(localStorage.getItem('drillrig_team_names')).people.map((x) => x.photo) }));
    check('H10h his Google picture is asked for, small; an address that is not Google is not', asked.includes(PIC) && !asked.some((u) => /evil/.test(u)) && face.kept.join() === `${PIC},`, { asked, face });
    check('H10i the picture did not come (no internet): the letters stay', face.now === 0, face);
    await app(() => document.querySelector('#tab-home .hm-cash-wait button').click()); await wait(400);
    t = await home();
    check('H10c Received: it leaves his cash, the line is gone', /Cash in hand now ₹19,800/.test(t) && !/gave you/.test(t) && await app(() => Boolean(window.boreBillApp.loadFromStorage('borebill_cash').find((e) => e.id === 'd').receivedAt)), t.slice(0, 300));
    check('H10d To pay: the bunk and the salary', /To pay ₹10,000 Shops, salary/.test(t), t.slice(0, 900));
    await app(() => document.getElementById('hmPay').click()); await wait(400);
    t = await top();
    check('H10e each part, tap opens its page', /₹10,000/.test(t) && /Shops\s*₹9,200/.test(t) && /Staff salary\s*₹800/.test(t), t);
    check('H10f nothing overlapping', (await popupProblems('To pay')).length === 0);
    await app(() => document.getElementById('hmPay-staff').click()); await wait(500);
    check('H10g Staff', /Staff/.test(await top()), await top()); await closeAll();
});
await step('H11 a manager: the cash with me', async () => {
    await as('manager', RIGS.slice(0, 1), { userId: 'u-m1', userName: 'Ravi', perms: { reports: true, bills: true, expenses: true, stock: true, workers: true } });
    const t = await home();
    check('H11 how it came to that', /Cash with me ₹19,800 .*Spent − ₹1,200 Given to the owner − ₹9,000 \+ Expense Give to owner Today, Rig 1/.test(t) && /\+ ₹30,000/.test(t), t.slice(0, 600));
    check('H11b nothing of the owner: no To pay, no cash of others', !/To pay|Cash in hand/.test(t), t);
    await app(() => [...document.querySelectorAll('#tab-home .hm-cash-b button')][1].click()); await wait(400);
    check('H11c Give to owner opens the keypad', /Give cash back/.test(await top()), await top()); await closeAll();
});

await step('H12 a tap on a person opens their own rig, with them chosen (real phone, 28 Dec 2026: "Everyone" of Rig 1 opened)', async () => {
    const E = (id, who, r, amount) => ({ id, type: 'in', from: 'owner', amount, date: ago(1), createdAt: 'x', rigId: r, paidBy: 'cash', holderId: who, holderName: who === 'u-m1' ? 'Ravi' : 'Kumar' });
    await as('owner', RIGS.slice(0, 2), {}, { borebill_cash: [E('a', 'u-m1', RIGS[0].id, 3000), E('b', 'u-m2', RIGS[1].id, 7000), E('c', 'u-m1', null, 500)] });
    for (const [n, rig] of [['Kumar', RIGS[1].name], ['Ravi', RIGS[0].name]]) {
        await app(() => window.boreBillApp.switchTab('tab-home', false, false)); await wait(300);
        await app((n) => [...document.querySelectorAll('#tab-home .hm-cash-r')].find((x) => x.innerText.includes(n)).click(), n); await wait(400);
        const t = await app(() => ({ who: document.querySelector('.ex-page input[name="caWho"]:checked')?.closest('label')?.innerText.trim(), page: document.querySelector('.ex-page')?.innerText.replace(/\s+/g, ' ').slice(0, 200) }));
        check(`H12 ${n}`, t.who === n && t.page.includes(rig), t);
    }
});

await finish();
