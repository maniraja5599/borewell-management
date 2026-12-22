// Bits & hammers purchase bill (owner pick P1) in a phone-sized browser: one "Bought from" line, + Bit with
// the brand's last price, Add & next bit, same Bit ID twice refused, + Hammer, Pay later → due,
// Dealers page (due, Pay dealer, part payment, ledger), Paid now → one Expenses entry, price at each, Best value medals.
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
        a.saveToStorage('borebill_dealers', []);
        window.__toasts = [];
        if (!a.__toastWrapped) { const o = a.showToast.bind(a); a.showToast = (m, ...r) => { window.__toasts.push(String(m)); return o(m, ...r); }; a.__toastWrapped = true; }
    }, M, R1);
    await wait(300);
}
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const pick = (re) => app((src) => { const r = new RegExp(src); const l = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-seg label')].find((x) => r.test(x.innerText.trim())); if (l) l.querySelector('input').click(); return !!l; }, re.source);
/** "Bought from" line → the list → this shop. */
const from = async (name) => { await app(() => [...document.querySelectorAll('.lg-from')].pop().click()); await wait(350); await app((n) => [...document.querySelectorAll('.tt-pick')].find((x) => x.innerText.includes(n)).click(), name); await wait(350); };
const openDealers = async () => { await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.openDealers(); }); await wait(400); };
const dealer = async (name) => { await app((n) => [...document.querySelectorAll('.lg-drow')].find((x) => x.innerText.includes(n)).click(), name); await wait(400); };
const type = async (sel, v) => { await app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); };

await freshCompany();
await step('B1 Stock → Bits & hammers → Add purchase opens the purchase bill', async () => {
    await seed('owner');
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
    await clickIn(/^Add purchase$/); await wait(400);
    const t = await top();
    await app(() => document.querySelector('.lg-from').click()); await wait(350);
    const list = await top();
    check('B1 purchase bill: "Bought from" line, + Bit / + Hammer; the list has Balaji Traders, Sri Murugan, Add dealer', /New purchase/.test(t) && /Bought from/.test(t) && /Bit/.test(t) && /Hammer/.test(t) && /Balaji Traders/.test(list) && /Sri Murugan/.test(list) && /Add dealer/.test(list), { t: t.slice(0, 300), list });
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
});
await step('B1b + Hammer opens a small popup on top; Cancel adds nothing', async () => {
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][1].click()); await wait(300);
    const pop = await app(() => document.querySelector('.tt-sheet.bb-item-sheet h2')?.textContent || '');
    await clickIn(/^Cancel$/); await wait(300);
    const r = await app(() => ({ items: document.querySelectorAll('.bb-it').length, pop: !!document.querySelector('.bb-item-sheet'), bill: !!document.querySelector('.bb-add'), toast: window.__toasts.filter((x) => /hammer/i.test(x)).length }));
    check('B1b "Add a hammer" popup; Cancel → closed, no hammer, bill still open', pop === 'Add a hammer' && r.items === 0 && !r.pop && r.bill && r.toast === 0, { title: pop, ...r, toasts: await app(() => window.__toasts) });
});
await step('B2 Balaji → + Bit: Mission, last price 9,200 filled; Add & next bit keeps price', async () => {
    await from('Balaji');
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
    await app(() => document.getElementById('bbLater').click()); await wait(200);
    await app(() => document.querySelector('.bb-go').click()); await wait(500);
    const r = await app(() => ({ toast: window.__toasts.pop() || '', open: document.querySelectorAll('.tt-sheet').length, page: [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '' }));
    check('B4 saved: toast "2 bits, 1 hammer saved · ₹59,400 to pay Balaji Traders", bill closed, KB-31 + KB-32 in use', /2 bits, 1 hammer saved · ₹59,400 to pay Balaji Traders/.test(r.toast) && r.open === 2 && /KB-31/.test(r.page) && /KB-32/.test(r.page), { toast: r.toast, open: r.open });
});
await step('B5 Dealers: Balaji to pay ₹59,400 → Pay ₹9,400 → ₹50,000; the ledger shows both', async () => {
    await openDealers();
    let t = await top();
    check('B5a list: Balaji Traders ₹59,400 To pay; Sri Murugan All paid', /Balaji Traders[^]*₹59,400\s+To pay/.test(t) && /Sri Murugan[^]*All paid/.test(t), t.slice(0, 600));
    await dealer('Balaji');
    await clickIn(/^Pay dealer$/); await wait(300);
    await type('#dlPayAmt', '99999');
    await clickIn(/^Save/); await wait(300);
    check('B5b more than the due is refused', /more than you owe \(₹59,400\)/.test(await top()));
    await type('#dlPayAmt', '9400');
    await app(() => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.lg-wide')].pop(); b.click(); b.click(); }); await wait(500);
    t = await top();
    const n = await app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).filter((e) => e.dealerPay).length);
    check('B5c two quick taps = one payment; to pay ₹50,000; "₹9,400 paid to Balaji Traders. In Expenses."', n === 1 && /To pay Balaji Traders\s+₹50,000/.test(t) && /₹9,400 paid to Balaji Traders\. In Expenses\./.test(t), { n, t: t.slice(0, 500) });
    const rows = await app(() => [...document.querySelectorAll('.lg-row')].map((r) => r.innerText.replace(/\s+/g, ' ')));
    check('B5d ledger: "You paid ₹9,400 To pay ₹50,000" then "2 bits, 1 hammer ₹59,400"', /You paid.*₹9,400 To pay ₹50,000/.test(rows[0]) && /2 bits, 1 hammer.*₹59,400 To pay ₹59,400/.test(rows[1]), rows);
    const probs = await popupProblems('Balaji Traders');
    check('B5e nothing overlapping in the ledger', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/dealer.png` });
});
await step('B6 Sri Murugan → Add purchase → 1 bit paid now → one Expenses entry', async () => {
    await openDealers(); await dealer('Sri Murugan');
    await clickIn(/^Add purchase$/); await wait(500);
    const on = await app(() => document.querySelector('.lg-from')?.innerText || '');
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][0].click()); await wait(300);
    const price = await app(() => document.getElementById('bbPrice').value);
    await type('#bbCode', 'KB-40');
    await clickIn(/^Add to bill$/); await wait(300);
    const paid = await app(() => document.getElementById('bbPaid').value);
    await app(() => { const b = document.querySelector('.bb-go'); b.click(); b.click(); }); await wait(500);
    const r = await app(() => ({ toast: window.__toasts.pop() || '', n: window.boreBillApp.loadFromStorage('borebill_tools', []).filter((t) => t.code === 'KB-40').length, cash: window.boreBillApp.loadFromStorage('borebill_cash', []).filter((e) => e.amount === 9500).length }));
    check('B6 Sri Murugan picked, price 9500 from last time, paid now filled, two quick taps = one bill, "1 bit saved · ₹9,500 in Expenses"', /Sri Murugan/.test(on) && price === '9500' && paid === '9500' && r.n === 1 && r.cash === 1 && /1 bit saved · ₹9,500 in Expenses/.test(r.toast), { on, price, paid, ...r });
});
await step('B6b part payment: 41,000 hammer, 11,000 now → ₹30,000 to pay, ₹11,000 in Expenses', async () => {
    await openDealers(); await dealer('Sri Murugan');
    await clickIn(/^Add purchase$/); await wait(500);
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][1].click()); await wait(300);
    await pick(/^9″/); await wait(200);
    await type('#bbPrice', '41000');
    await clickIn(/^Add to bill$/); await wait(300);
    await type('#bbBill', 'A-118');
    await type('#bbPaid', '11000');
    const later = await app(() => document.getElementById('bbLater').innerText);
    await app(() => document.querySelector('.bb-go').click()); await wait(600);
    const toast = await app(() => window.__toasts.pop() || '');
    const t = await top();
    check('B6b "To pay later ₹30,000"; ledger: To pay ₹30,000, bill no. A-118, You paid ₹11,000', /₹30,000/.test(later) && /₹11,000 in Expenses · ₹30,000 to pay Sri Murugan/.test(toast) && /To pay Sri Murugan\s+₹30,000/.test(t) && /bill no\. A-118/.test(t) && /You paid/.test(t), { later, toast, t: t.slice(0, 700) });
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
});
await step('B7 Bits & hammers: Best value medals; bit row shows the distributor', async () => {
    const t = await top();
    check('B7b2 price at each: Mission bit, Balaji ₹9,200 BEST', /Mission bit — price at each/.test(t) && /BEST/.test(t), t.slice(-400));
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
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
    const t = await top();
    await clickIn(/^Add purchase$/); await wait(300);
    await app(() => [...document.querySelectorAll('.bb-add .tt-btn')][0].click()); await wait(200);
    await type('#bbCode', 'KB-77');
    await clickIn(/^Add to bill$/); await wait(200);
    const sw = await app(() => !!document.querySelector('.tt-sheet .sh-toggle, .tt-sheet .lg-who, #bbPaid'));
    await openDealers(); const l = await top(); await dealer('Balaji'); const d = await top();
    check('B8 office (stock only): no money of dealers anywhere, no Paid now box, no Expenses switch', !/to pay/i.test(t) && !/to pay|₹0|Paid/i.test(l) && !/to pay|Pay dealer|Share/i.test(d) && !sw, { t: t.slice(0, 300), sw });
});
await step('B9 manager adds the dealer\'s mobile → Call; the old balance is the owner\'s', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('manager');
    await openDealers(); await dealer('Balaji');
    await clickIn(/^Add mobile$/); await wait(400);
    const old = await app(() => !!document.getElementById('dlOld'));
    await type('#dlPhone', '12345');
    await clickIn(/^Save dealer$/); await wait(300);
    const bad = await top();
    await type('#dlPhone', '98765 43210');
    await clickIn(/^Save dealer$/); await wait(500);
    const r = await app(() => ({ href: [...document.querySelectorAll('.tt-sheet')].pop().querySelector('a[href^="tel:"]')?.getAttribute('href'), list: window.boreBillApp.loadFromStorage('borebill_dealers', []) }));
    check('B9 manager: short number refused, then Call → tel:+919876543210; no old balance box', /10/.test(bad) && r.href === 'tel:+919876543210' && !old && r.list.length === 1, { old, ...r });
});
await step('B9b owner: Add dealer with an old balance; the same name twice is refused; rename keeps the bills', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('owner');
    await app(() => window.boreBillApp.saveToStorage('borebill_dealers', []));
    await openDealers();
    await clickIn(/^Add dealer$/); await wait(300);
    await type('#dlName', 'Kongu Pipes'); await type('#dlOld', '5000');
    await clickIn(/^Save dealer$/); await wait(500);
    let t = await top();
    check('B9b1 in the list with ₹5,000 to pay', /Kongu Pipes added/.test(t) && /Kongu Pipes[^]*₹5,000\s+To pay/.test(t), t);
    await clickIn(/^Add dealer$/); await wait(300);
    await type('#dlName', ' kongu  PIPES '); await clickIn(/^Save dealer$/); await wait(300);
    check('B9b2 same name again: refused', /already in your dealers/.test(await top()));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
    await app(() => { const o = document.getElementById('unsavedDiscard') || [...document.querySelectorAll('button')].find((b) => /^(Discard|Don.t save|Leave)/.test(b.innerText.trim()) && b.getClientRects().length); o?.click(); }); await wait(300);
    await openDealers(); await dealer('Balaji');
    await clickIn(/^Add mobile$|^Details$/); await wait(300);
    await type('#dlName', 'Balaji Drilling Tools'); await clickIn(/^Save dealer$/); await wait(500);
    t = await top();
    check('B9b3 new name, the old bills are still there', /Balaji Drilling Tools/.test(t) && /₹38,000/.test(t) && /₹9,200/.test(t), t.slice(0, 600));
});
await step('B10 manager pays a dealer → the payment is on the rig (shows in their Expenses), not "no rig"', async () => {
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await seed('manager');
    await app((R1) => {
        const a = window.boreBillApp;
        const t = { id: 'tpl', tool: 'bit', code: 'KB-90', brand: 'Mission', from: 'Balaji Traders', status: 'active', rigId: R1, purchasedOn: new Date().toISOString().slice(0, 10), price: 9000, payLater: true };
        a.saveToStorage('borebill_tools', [t]);
    }, R1);
    await wait(300);
    await openDealers(); await dealer('Balaji');
    await clickIn(/^Pay dealer$/); await wait(300);
    const asked = await app(() => document.querySelectorAll('.lg-who button').length);
    await type('#dlPayAmt', '4000');
    await clickIn(/^Save/); await wait(400);
    check('B10a a manager is never asked who gave it: their own money', asked === 0 && await app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).every((e) => e.holderId === 'u1')));
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    // Menu → Expenses (Expenses C, 18 Dec 2026: the Stock diesel card opens the Diesel page now)
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile, #rigWorkCard .rw-row')].find((x) => /^\s*Expenses/.test(x.innerText)).click()); await wait(500);
    const t = await top();
    check('B10 manager Expenses (Rig 1) lists "Due paid · Balaji Traders" ₹4,000', /Due paid · Balaji Traders/.test(t) && /4,000/.test(t), t.replace(/\n/g, ' '));
});
await finish();
