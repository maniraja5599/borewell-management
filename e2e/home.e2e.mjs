// Home = Dashboard (owner 19 Dec 2026: N2 bar, Home after the first bill, bottom bar Home · Bills ·
// + New Bill · Rates · Menu, Customers as a Menu tile). v3: To collect card, month list with bars,
// Balance (Got − Spent) next to last month, Stock & tools rows with bars; no question sentences.
//   npm run build && npx vite preview --port 4173   then   node e2e/home.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, typeInto } = await startHarness('home');

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const now = new Date();
const M = ymd(now).slice(0, 7);
const ago = (n) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
const active = () => app(() => document.querySelector('.tab-panel.active')?.id);
const navOn = () => app(() => document.querySelector('.b-nav-item.active')?.dataset.tab);
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const homeOn = async () => { await app(() => localStorage.removeItem('drillrig_home_start_off')); await p.reload({ waitUntil: 'networkidle0' }); await wait(1200); };
const ask = (re) => app((src) => { const b = [...document.querySelectorAll('#tab-home .hm-li, #tab-home .hm-due, #tab-home .hm-bal')].find((x) => new RegExp(src, 'i').test(x.innerText.trim())); b?.click(); return !!b; }, re.source);

await step('H1 new business (no bill yet): the app opens on New Bill, not Home', async () => {
    await freshCompany();
    await homeOn();
    check('H1 opens on New Bill', await active() === 'tab-bill', await active());
    const nav = await app(() => [...document.querySelectorAll('.bottom-nav .b-nav-item')].map((b) => b.querySelector('.b-nav-label')?.textContent.trim()));
    check('H1b bottom bar: Home · Bills · New Bill · Rates · Menu (no Customers)', JSON.stringify(nav) === JSON.stringify(['Home', 'Bills', 'New Bill', 'Rates', 'Menu']), nav);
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
    check('H2b To collect card: ₹1,87,000 · 3 customers · 1 over 90 days', /TO COLLECT · ALL BILLS ₹1,87,000 3 customers · 1 over 90 days/i.test(t), t.slice(0, 400));
    check('H2c month list: Billed ₹1,00,000 · Got ₹60,000 · Spent ₹20,000 (Most: Diesel ₹18,000)', /Billed ₹1,00,000/.test(t) && /Got ₹60,000/.test(t) && /Spent ₹20,000/.test(t) && /Most: Diesel ₹18,000/.test(t), t);
    check('H2d Balance = Got − Spent ₹40,000, with last month next to it', /BALANCE · \w{3} ₹40,000/i.test(t) && /LAST MONTH · \w{3} ₹/i.test(t), t);
    check('H2e Stock & tools rows with bars: Diesel · Pipes · Bits · Hammer; no question sentences', /STOCK & TOOLS/i.test(t) && /Diesel/.test(t) && /Pipes 7/.test(t) && /Bits \d+ in use/.test(t) && /Hammer/.test(t) && !/Who owes|Where did money go|How much work/.test(t), t);
    check('H2f bars drawn (Billed / Got / Spent)', await app(() => document.querySelectorAll('#tab-home .hm-mcard .hm-bar').length) === 3);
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

await step('H4 See: where money went, work, month by month', async () => {
    await ask(/^Spent/); await wait(400);
    let t = await top();
    check('H4 Spent ₹20,000: Diesel ₹18,000 · 90%', /₹20,000/.test(t) && /Diesel/.test(t) && /₹18,000 · 90%/.test(t), t.slice(0, 300));
    await closeAll();
    await ask(/^Billed/); await wait(400);
    t = await top();
    check('H4b this month: 2 bores, 1,000 ft, ₹100 per ft, diesel ₹18 per ft', /Bores\s*2/i.test(t) && /1,000 ft/.test(t) && /₹100/.test(t) && /₹18/.test(t), t.slice(0, 300));
    await closeAll();
    await ask(/Balance/i); await wait(400);
    const cols = await app(() => document.querySelectorAll('.tt-sheet .hm-col').length);
    check('H4c 6 months in the chart', cols === 6, cols);
    await app(() => [...document.querySelectorAll('.tt-sheet .hm-mrow')][1].click()); await wait(400);
    const month = await app(() => document.querySelector('#tab-home .hm-month strong')?.textContent);
    check('H4d tap last month → Home shows that month', !!month && !month.includes(String(new Date().toLocaleString('en', { month: 'short' }))), month);
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300);
});

await step('H4e Stock rows open their pages', async () => {
    await ask(/^Diesel/); await wait(500);
    const t = await top();
    check('H4e Diesel row → Diesel page', /Diesel/.test(t), t.slice(0, 120));
    await closeAll();
    await ask(/^Hammer/); await wait(500);
    const h = await top();
    check('H4f Hammer row → Hammers page', /Hammer/.test(h), h.slice(0, 120));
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

await step('H7 top bar Dashboard opens Home', async () => {
    await app(() => document.getElementById('headerDashboardBtn').click()); await wait(400);
    check('H7 Dashboard → Home tab (no page change)', await active() === 'tab-home' && /index|\/$/.test(await p.url()), { tab: await active(), url: await p.url() });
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

await finish();
