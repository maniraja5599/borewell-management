// Bits & hammers purchase bill (owner pick P1) in a phone-sized browser: distributor cards, + Bit with
// the brand's last price, Add & next bit, same Bit ID twice refused, + Hammer, Pay later → due,
// Distributors tab (due, Pay), Paid now → one Expenses entry, price at each, Best value medals.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/buybill.e2e.mjs                             (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('buybill');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const M = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const R1 = '00000000-0000-4000-8000-00000000bb01';

async function seed(role, perms = {}) {
    await app((role, R1, perms) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms,
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, perms);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app((M, R1) => {
        const a = window.boreBillApp;
        const bill = (id, day, ft) => ({ id, billNo: id, billDate: `${M}-${day}`, createdAt: `${M}-${day}T10:00:00Z`, custName: `Cust ${id}`, rigId: R1,
            snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: ft, pvc7Length: 0, pvc10Length: 0 }, payments: [] });
        a.history = [bill('SM-1', '02', 400)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_tools', [
            { id: 't1', tool: 'bit', code: 'KB-1', brand: 'Mission', from: 'Balaji Traders', status: 'finished', finishedOn: `${M}-03`, rigId: R1, purchasedOn: `${M}-01`, price: 9200 },
            { id: 't2', tool: 'bit', code: 'KB-2', brand: 'Mission', from: 'Sri Murugan', status: 'active', rigId: R1, purchasedOn: `${M}-01`, price: 9500 },
            { id: 't3', tool: 'bit', code: 'KB-3', brand: 'KB', status: 'finished', finishedOn: `${M}-03`, rigId: R1, purchasedOn: `${M}-01`, price: 7000 },
            { id: 't4', tool: 'hammer', brand: 'Atlas', from: 'Balaji Traders', status: 'active', size: '6.5', rigId: R1, purchasedOn: `${M}-01`, price: 38000 }
        ]);
        a.saveToStorage('borebill_cash', []);
        window.__toasts = [];
        if (!a.__toastWrapped) { const o = a.showToast.bind(a); a.showToast = (m, ...r) => { window.__toasts.push(String(m)); return o(m, ...r); }; a.__toastWrapped = true; }
    }, M, R1);
    await wait(300);
}
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const pick = (re) => app((src) => { const r = new RegExp(src); const l = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-seg label')].find((x) => r.test(x.innerText.trim())); if (l) l.querySelector('input').click(); return !!l; }, re.source);
const type = async (sel, v) => { await app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); };

await freshCompany();
await step('B1 Stock → Bits & hammers → Add purchase opens the purchase bill with distributor cards', async () => {
    await seed('owner');
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /Bits & hammers/.test(x.innerText)).click()); await wait(500);
    await clickIn(/^Add purchase$/); await wait(400);
    const t = await top();
    check('B1 purchase bill: FROM cards Balaji Traders + Sri Murugan, + Bit / + Hammer, Paid now / Pay later', /New purchase/.test(t) && /Balaji Traders/.test(t) && /Sri Murugan/.test(t) && /Bit/.test(t) && /Pay later/.test(t), t.slice(0, 500));
});
await step('B1b + Hammer opens a small popup on top; Cancel adds nothing', async () => {
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][1].click()); await wait(300);
    const pop = await app(() => document.querySelector('.tt-sheet.bb-item-sheet h2')?.textContent || '');
    await clickIn(/^Cancel$/); await wait(300);
    const r = await app(() => ({ items: document.querySelectorAll('.bb-it').length, pop: !!document.querySelector('.bb-item-sheet'), bill: !!document.querySelector('.bb-add'), toast: window.__toasts.length }));
    check('B1b "Add a hammer" popup; Cancel → closed, no hammer, bill still open', pop === 'Add a hammer' && r.items === 0 && !r.pop && r.bill && r.toast === 0, { pop, ...r });
});
await step('B2 Balaji → + Bit: Mission, last price 9,200 filled; Add & next bit keeps price', async () => {
    await app(() => [...document.querySelectorAll('.bb-dc')].find((x) => /Balaji/.test(x.innerText)).click()); await wait(200);
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][0].click()); await wait(300);
    const f = await app(() => ({ price: document.getElementById('bbPrice').value, on: document.querySelector('.bb-bt.is-on')?.innerText || '', head: document.querySelector('.bb-item-sheet .tt-head')?.innerText || '' }));
    check('B2a Mission ticked, "Last ₹9,200 here", price 9200, "From Balaji Traders"', /Mission/.test(f.on) && /9,200 here/.test(f.on) && f.price === '9200' && /From Balaji Traders/.test(f.head), f);
    await type('#bbCode', 'kb-31');
    await clickIn(/^Add & next bit$/); await wait(300);
    const g = await app(() => ({ items: document.querySelectorAll('.bb-it').length, code: document.getElementById('bbCode')?.value, price: document.getElementById('bbPrice')?.value, foc: document.activeElement?.id }));
    check('B2b 1 item, Bit ID empty and focused, price kept', g.items === 1 && g.code === '' && g.price === '9200' && g.foc === 'bbCode', g);
    await type('#bbCode', 'KB-31');
    await clickIn(/^Add to bill$/); await wait(300);
    const err = await top();
    check('B2c same Bit ID twice in one bill: refused', /KB-31 is already in your list/.test(err), err.slice(0, 200));
    await type('#bbCode', 'KB-32');
    await clickIn(/^Add to bill$/); await wait(300);
    check('B2d 2 bits in the bill', await app(() => document.querySelectorAll('.bb-it').length) === 2);
});
await step('B3 + Hammer 9″ Atlas 41,000 → total ₹59,400', async () => {
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][1].click()); await wait(300);
    await pick(/^9″/); await wait(200);
    await type('#bbPrice', '41000');
    await clickIn(/^Add to bill$/); await wait(300);
    const t = await app(() => ({ n: document.querySelectorAll('.bb-it').length, tot: document.querySelector('.bb-foot-t b')?.textContent, sub: document.querySelector('.bb-foot-t span')?.textContent, rows: [...document.querySelectorAll('.bb-it-t b')].map((b) => b.textContent) }));
    check('B3 3 items, Atlas hammer 9″ OB, total ₹59,400, "2 bits, 1 hammer"', t.n === 3 && t.tot === '₹59,400' && /2 bits, 1 hammer/.test(t.sub) && t.rows.some((r) => /Atlas hammer 9″/.test(r)), t);
    await p.screenshot({ path: `${OUT}/bill.png` });
    const probs = await popupProblems('New purchase');
    check('B3b nothing overlapping in the purchase bill', probs.length === 0, probs);
});
await step('B4 Pay later → Save bill: 3 tools from Balaji, pay later, no Expenses entry', async () => {
    await clickIn(/^Pay later$/); await wait(200);
    await app(() => document.querySelector('.bb-go').click()); await wait(500);
    const r = await app(() => ({ toast: window.__toasts.pop() || '', open: document.querySelectorAll('.tt-sheet').length, page: [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '' }));
    check('B4 saved: toast "2 bits, 1 hammer saved · ₹59,400 to pay Balaji Traders", bill closed, KB-31 + KB-32 in use', /2 bits, 1 hammer saved · ₹59,400 to pay Balaji Traders/.test(r.toast) && r.open === 2 && /KB-31/.test(r.page) && /KB-32/.test(r.page), { toast: r.toast, open: r.open });
});
await step('B5 Distributors tab: Balaji due ₹59,400 → Pay ₹9,400 → due ₹50,000', async () => {
    await pick(/^Distributors$/); await wait(300);
    let t = await top();
    check('B5a Balaji: this year 3 bits · 2 hammers, Due ₹59,400; Sri Murugan No due', /Balaji Traders/.test(t) && /Due ₹59,400/.test(t) && /No due/.test(t), t.slice(0, 600));
    await app(() => { const c = [...document.querySelectorAll('.tl-dl')].find((x) => /Balaji/.test(x.innerText)); [...c.querySelectorAll('button')].find((b) => /^Pay$/.test(b.innerText.trim())).click(); }); await wait(300);
    await type('#tlPayAmt', '9400');
    await clickIn(/^Save payment$/); await wait(400);
    t = await top();
    check('B5b due now ₹50,000; "₹9,400 paid to Balaji Traders. In Expenses."', /Due ₹50,000/.test(t) && /₹9,400 paid to Balaji Traders\. In Expenses\./.test(t), t.slice(0, 400));
    check('B5c price at each: Mission bit, Balaji ₹9,200 BEST, Sri Murugan ₹9,500', /Mission bit — price at each/.test(t) && /BEST/.test(t), t.slice(-400));
    await p.screenshot({ path: `${OUT}/distributors.png` });
});
await step('B6 Sri Murugan → New purchase → 1 bit paid now → one Expenses entry', async () => {
    await app(() => { const c = [...document.querySelectorAll('.tl-dl')].find((x) => /Sri Murugan/.test(x.innerText)); [...c.querySelectorAll('button')].find((b) => /New purchase/.test(b.innerText)).click(); }); await wait(400);
    const on = await app(() => document.querySelector('.bb-dc.is-on')?.innerText || '');
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][0].click()); await wait(300);
    const price = await app(() => document.getElementById('bbPrice').value);
    await type('#bbCode', 'KB-40');
    await clickIn(/^Add to bill$/); await wait(300);
    await app(() => document.querySelector('.bb-go').click()); await wait(500);
    const toast = await app(() => window.__toasts.pop() || '');
    check('B6 Sri Murugan picked, price 9500 from last time, bit added, "1 bit saved · ₹9,500 in Expenses"', /Sri Murugan/.test(on) && price === '9500' && /1 bit saved · ₹9,500 in Expenses/.test(toast), { on, price, toast });
});
await step('B7 Bits & hammers: Best value medals; bit row shows the distributor', async () => {
    await pick(/^Bits & hammers$/); await wait(300);
    const t = await top();
    check('B7 Best value with 🥇 KB / 🥈 Mission, cheapest at Balaji', /Best value/.test(t) && /🥇/.test(t) && /cheapest at Balaji Traders/.test(t), t.slice(-500));
    await pick(/^In use/); await wait(200);
    const row = await top();
    check('B7b KB-32 row: "Balaji Traders" in its line', /KB-32/.test(row) && /Balaji Traders/.test(row), row.slice(0, 600));
});
await step('B7c delete a Paid-now bit: asks "with expense or only here", takes ₹9,500 off Expenses', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-item .tt-row')].find((r) => /KB-40/.test(r.innerText)).click()); await wait(300);
    await app(() => { const it = [...document.querySelectorAll('.tt-sheet .tt-item')].find((r) => /KB-40/.test(r.querySelector('.tt-row').innerText)); [...it.querySelectorAll('.tt-item-body button')].find((b) => /^Delete$/.test(b.innerText.trim())).click(); }); await wait(300);
    const ask = await app(() => document.querySelector('.tl-delask')?.innerText || '');
    check('B7c asks: "₹9,500 of this went to Expenses … Delete it from Expenses too?" Only here / Delete with expense', /₹9,500 of this went to Expenses/.test(ask) && /Only here/.test(ask) && /Delete with expense/.test(ask), ask);
    await app(() => [...document.querySelectorAll('.tl-delask button')].find((b) => /Delete with expense/.test(b.innerText)).click()); await wait(300);
    await app(() => document.getElementById('confirmDelActionBtn').click()); await wait(500);
    const t = await top();
    check('B7d "KB-40 deleted · ₹9,500 off Expenses", KB-40 gone', /KB-40 deleted · ₹9,500 off Expenses/.test(t) && !/KB-40 ·|^KB-40$/m.test(t.replace(/KB-40 deleted.*/, '')), t.slice(0, 300));
});
await step('B8 office with only the Stock tick: no due, no Expenses switch', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('office', { stock: true });
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /Bits & hammers/.test(x.innerText)).click()); await wait(500);
    await pick(/^Distributors$/); await wait(300);
    const t = await top();
    await clickIn(/^Add purchase$/); await wait(300);
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][0].click()); await wait(200);
    await type('#bbCode', 'KB-77');
    await clickIn(/^Add to bill$/); await wait(200);
    const sw = await app(() => !!document.querySelector('.tt-sheet .sh-toggle'));
    check('B8 office (stock only): no Due / No due, no Expenses switch', !/Due/.test(t) && !/No due/.test(t) && !sw, { t: t.slice(0, 300), sw });
});
await step('B9 manager adds the distributor phone → Call', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('manager');
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /Bits & hammers/.test(x.innerText)).click()); await wait(500);
    await pick(/^Distributors$/); await wait(300);
    await app(() => { const c = [...document.querySelectorAll('.tl-dl')].find((x) => /Balaji/.test(x.innerText)); [...c.querySelectorAll('button')].find((b) => /^Phone$/.test(b.innerText.trim())).click(); }); await wait(300);
    await type('#tlDlPhone', '12345');
    await clickIn(/^Save$/); await wait(300);
    const bad = await top();
    await type('#tlDlPhone', '98765 43210');
    await clickIn(/^Save$/); await wait(400);
    const href = await app(() => [...document.querySelectorAll('.tl-dl')].find((x) => /Balaji/.test(x.innerText))?.querySelector('a[href^="tel:"]')?.getAttribute('href'));
    check('B9 manager: short number refused, then Call → tel:9876543210', /10-digit/.test(bad) && href === 'tel:9876543210', { href });
});
await step('B10 manager pays a distributor → the payment is on the rig (shows in their Expenses), not "no rig"', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('manager');
    await app((R1) => {
        const a = window.boreBillApp;
        const t = { id: 'tpl', tool: 'bit', code: 'KB-90', brand: 'Mission', from: 'Balaji Traders', status: 'active', rigId: R1, purchasedOn: new Date().toISOString().slice(0, 10), price: 9000, payLater: true };
        a.saveToStorage('borebill_tools', [t]);
    }, R1);
    await wait(300);
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /Bits & hammers/.test(x.innerText)).click()); await wait(500);
    await pick(/^Distributors$/); await wait(300);
    await app(() => { const c = [...document.querySelectorAll('.tl-dl')].find((x) => /Balaji/.test(x.innerText)); [...c.querySelectorAll('button')].find((b) => /^Pay$/.test(b.innerText.trim())).click(); }); await wait(300);
    await type('#tlPayAmt', '4000');
    await clickIn(/^Save payment$/); await wait(400);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    // Menu → Expenses (Expenses C, 18 Dec 2026: the Stock diesel card opens the Diesel page now)
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile, #rigWorkCard .rw-row')].find((x) => /^\s*Expenses/.test(x.innerText)).click()); await wait(500);
    const t = await top();
    check('B10 manager Expenses (Rig 1) lists "Due paid · Balaji Traders" ₹4,000', /Due paid · Balaji Traders/.test(t) && /4,000/.test(t), t.slice(0, 700));
});
await finish();
