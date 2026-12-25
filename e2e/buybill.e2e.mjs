// Buying a bit and buying a hammer, each its own page (owner, 25 Dec 2026), in a phone-sized browser: one "Bought from"
// line, the last price of the brand, one more bit in the same bill, same Bit ID twice refused, "Bought a hammer there too?",
// pay later → due, Dealers page (due, Pay dealer, part payment, ledger), paid now → one Expenses entry with the right
// amount, price at each, Best value medals.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/buybill.e2e.mjs                             (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems, openTile } = await startHarness('buybill');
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
const top = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop() || document.querySelector('#tab-expenses.active'))?.innerText || '');
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const pick = (re) => app((src) => { const r = new RegExp(src); const l = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-seg label')].find((x) => r.test(x.innerText.trim())); if (l) l.querySelector('input').click(); return !!l; }, re.source);
/** "Bought from" line → the list → this shop. */
const from = async (name) => { await app(() => [...document.querySelectorAll('.lg-from')].pop().click()); await wait(350); await app((n) => [...document.querySelectorAll('.tt-pick')].find((x) => x.innerText.includes(n)).click(), name); await wait(350); };
const openDealers = async () => { await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.openDealers(); }); await wait(400); };
const dealer = async (name) => { await app((n) => [...document.querySelectorAll('.lg-drow')].find((x) => x.innerText.includes(n)).click(), name); await wait(400); };
const type = async (sel, v) => { await app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); };

await freshCompany();
const doneBtn = async () => { await clickIn(/^Done$/); await wait(300); };
const save = async () => { await app(() => document.querySelector('.bb-go').click()); await wait(600); };
const cashNow = () => app(() => window.boreBillApp.loadFromStorage('borebill_cash', []).filter((e) => e.buyId).map((e) => [e.category, e.amount]));

await step('B1 Stock → Bits → Buy a bit: only the boxes of a bit', async () => {
    await seed('owner');
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
    await clickIn(/^Buy a bit$/); await wait(400);
    const t = await top();
    await app(() => document.querySelector('.lg-from').click()); await wait(350);
    const list = await top();
    check('B1 "Bought from", Bit ID, brand, size, price; no hammer in it; the list has Balaji Traders, Sri Murugan, Add dealer', /Bought from/.test(t) && /Bit ID/.test(t) && /New size/.test(t) && !/hammer/i.test(t) && /Balaji Traders/.test(list) && /Sri Murugan/.test(list) && /Add dealer/.test(list), { t: t.slice(0, 300), list });
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
});
await step('B2 Balaji: Mission, last price 9,200 filled; one more bit in the same bill', async () => {
    await from('Balaji');
    const f = await app(() => ({ price: document.getElementById('bbPrice').value, brand: document.getElementById('bbBrand').value, on: document.querySelector('.bb-brands .is-on')?.innerText || '', head: document.querySelector('.bb-head')?.innerText || '', go: document.querySelector('.bb-go').innerText.trim() }));
    check('B2a Mission, its last price 9,200, "Save ₹9,200"', f.brand === 'Mission' && f.on === 'Mission' && /Last one ₹9,200/.test(f.head) && f.price === '9200' && f.go === 'Save ₹9,200', f);
    await type('#bbCode', 'kb-31');
    await clickIn(/^Add one more bit$/); await wait(300);
    const g = await app(() => ({ items: document.querySelectorAll('.bb-it').length, code: document.getElementById('bbCode')?.value, price: document.getElementById('bbPrice')?.value, foc: document.activeElement?.id, go: document.querySelector('.bb-go').innerText.trim() }));
    check('B2b one bit in the list, Bit ID empty and ready to type, price kept', g.items === 1 && g.code === '' && g.price === '9200' && g.foc === 'bbCode' && g.go === 'Save ₹9,200', g);
    await type('#bbCode', 'KB-31'); await clickIn(/^Add one more bit$/); await wait(300);
    const err = await top();
    check('B2c same Bit ID twice in one bill: refused', /KB-31 is already in your list/.test(err), err.slice(0, 200));
    await type('#bbCode', 'KB-32'); await wait(150);
    const go = await app(() => document.querySelector('.bb-go').innerText.trim());
    check('B2d the button counts both: "Save 2 bits · ₹18,400"', go === 'Save 2 bits · ₹18,400', go);
    await app(() => document.activeElement?.blur()); await wait(300);
    const probs = await popupProblems('New purchase');
    check('B2e nothing overlapping', probs.length === 0, probs);
    const below = await app(() => { const s = document.querySelector('.bb-foot').getBoundingClientRect(); const b = document.querySelector('.bb-foot').closest('.tt-body').getBoundingClientRect(); return Math.round(b.bottom - s.bottom); });
    check('B2f nothing shows below the Save button while scrolling', below <= 1, below);
    await p.screenshot({ path: `${OUT}/bill.png` });
});
await step('B3 pay later → saved, no Expenses entry; "Bought a hammer there too?" → its own page, shop filled in', async () => {
    await app(() => document.getElementById('bbLater').click()); await wait(200);
    await save();
    const t = await top();
    check('B3a "Bits saved", 2 bits · ₹18,400 · Balaji Traders, nothing in Expenses', /Bits saved/.test(t) && /2 bits · ₹18,400 · Balaji Traders/.test(t) && (await cashNow()).length === 0, { t, cash: await cashNow() });
    await clickIn(/Bought a hammer there too/); await wait(400);
    const h = await top();
    check('B3b the hammer page: Balaji Traders filled in, no boxes of a bit', /Balaji Traders/.test(h) && !/Bit ID|New size/.test(h) && /Hammer number/.test(h), h.slice(0, 400));
    await pick(/^9″/); await wait(200);
    await type('#bbBrand', 'Atlas'); await type('#bbPrice', '41000');
    await app(() => document.getElementById('bbLater').click()); await wait(200);
    await save();
    const r = await app(() => ({ toast: window.__toasts.pop() || '', tools: window.boreBillApp.loadFromStorage('borebill_tools', []).filter((x) => x.payLater).map((x) => [x.tool, x.from, x.price]), page: [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '' }));
    check('B3c saved: "₹41,000 to pay Balaji Traders"; back on Bits with KB-31 and KB-32', /1 hammer saved · ₹41,000 to pay Balaji Traders/.test(r.toast) && r.tools.length === 3 && /KB-31/.test(r.page) && /KB-32/.test(r.page) && !/Atlas/.test(r.page), r);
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
    check('B5d ledger: "You paid ₹9,400 To pay ₹50,000", then the hammer and the bits, each its own line', /You paid.*₹9,400 To pay ₹50,000/.test(rows[0]) && /1 hammer.*₹41,000 To pay ₹59,400/.test(rows[1]) && /2 bits.*₹18,400 To pay ₹18,400/.test(rows[2]), rows);
    const probs = await popupProblems('Balaji Traders');
    check('B5e nothing overlapping in the ledger', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/dealer.png` });
});
await step('B6 Sri Murugan → Add purchase → 1 bit paid now → one Expenses entry of the same amount', async () => {
    await openDealers(); await dealer('Sri Murugan');
    await clickIn(/^Add purchase$/); await wait(500);
    const on = await app(() => document.querySelector('.lg-from')?.innerText || '');
    const price = await app(() => document.getElementById('bbPrice').value);
    await type('#bbCode', 'KB-40');
    const paid = await app(() => document.getElementById('bbPaid').value);
    await app(() => { const b = document.querySelector('.bb-go'); b.click(); b.click(); }); await wait(600);
    const t = await top(); await doneBtn();
    const r = await app(() => ({ n: window.boreBillApp.loadFromStorage('borebill_tools', []).filter((t) => t.code === 'KB-40').length }));
    check('B6 Sri Murugan picked, price 9500 from last time, two quick taps = one bill, ₹9,500 in Expenses (once, under Bits)', /Sri Murugan/.test(on) && price === '9500' && paid === '9500' && r.n === 1 && /₹9,500 in Expenses/.test(t) && JSON.stringify(await cashNow()) === '[["bit_buy",9500]]', { on, price, paid, ...r, t, cash: await cashNow() });
});
await step('B6a two bits paid now: Expenses gets the bill total, never more (25 Dec 2026)', async () => {
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); window.boreBillApp.openPurchase({ tab: 'bit', dealer: 'Sri Murugan' }); }); await wait(400);
    await type('#bbCode', 'KB-51'); await clickIn(/^Add one more bit$/); await wait(300); await type('#bbCode', 'KB-52');
    const go = await app(() => document.querySelector('.bb-go').innerText.trim());
    await save(); const t = await top(); await doneBtn();
    const c = await cashNow();
    check('B6a "Save 2 bits · ₹19,000" → ₹19,000 in Expenses', go === 'Save 2 bits · ₹19,000' && /₹19,000 in Expenses/.test(t) && c.length === 2 && c.some((x) => x[1] === 19000), { go, t, c });
    await app(() => { const a = window.boreBillApp; a.saveToStorage('borebill_tools', a.loadFromStorage('borebill_tools', []).filter((x) => !/KB-5[12]/.test(x.code || ''))); a.saveToStorage('borebill_cash', a.loadFromStorage('borebill_cash', []).filter((x) => x.amount !== 19000)); });
});
await step('B6b part payment: 41,000 hammer, 11,000 now → ₹30,000 to pay, ₹11,000 in Expenses', async () => {
    await openDealers(); await dealer('Sri Murugan');
    await clickIn(/^Add purchase$/); await wait(500);
    await app(() => document.querySelector('.sh-tab[data-tab="hammer"]').click()); await wait(400);
    await pick(/^9″/); await wait(200);
    await type('#bbBrand', 'Atlas'); await type('#bbPrice', '41000');
    await type('#bbBill', 'A-118');
    await type('#bbPaid', '11000');
    const later = await app(() => document.getElementById('bbLater').innerText);
    await save();
    const s = await top(); await doneBtn();
    const t = await top();
    check('B6b "To pay later ₹30,000"; ledger: To pay ₹30,000, bill no. A-118, You paid ₹11,000', /₹30,000/.test(later) && /Hammer saved/.test(s) && /₹11,000 in Expenses · ₹30,000 to pay Sri Murugan/.test(s) && /To pay Sri Murugan\s+₹30,000/.test(t) && /bill no\. A-118/.test(t) && /You paid/.test(t) && (await cashNow()).some((x) => x[0] === 'hammer_buy' && x[1] === 11000), { later, s, t: t.slice(0, 700), c: await cashNow() });
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Bits/.test(x.innerText.trim())).click()); await wait(500);
});
await step('B7 Bits: Best value medals; bit row shows the distributor', async () => {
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
    await clickIn(/^Buy a bit$/); await wait(300);
    await type('#bbCode', 'KB-77'); await wait(200);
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
    await clickIn(/^Save$/); await wait(300);
    const bad = await top();
    await type('#dlPhone', '98765 43210');
    await clickIn(/^Save$/); await wait(500);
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
    await clickIn(/^Save$/); await wait(500);
    let t = await top();
    check('B9b1 in the list with ₹5,000 to pay', /Kongu Pipes added/.test(t) && /Kongu Pipes[^]*₹5,000\s+To pay/.test(t), t);
    await clickIn(/^Add dealer$/); await wait(300);
    await type('#dlName', ' kongu  PIPES '); await clickIn(/^Save$/); await wait(300);
    check('B9b2 same name again: refused', /already in your dealers/.test(await top()));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
    await app(() => { const o = document.getElementById('unsavedDiscard') || [...document.querySelectorAll('button')].find((b) => /^(Discard|Don.t save|Leave)/.test(b.innerText.trim()) && b.getClientRects().length); o?.click(); }); await wait(300);
    await openDealers(); await dealer('Balaji');
    await clickIn(/^Add mobile$|^Details$/); await wait(300);
    await type('#dlName', 'Balaji Drilling Tools'); await clickIn(/^Save$/); await wait(500);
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
    await openTile('Expenses');
    const t = await top();
    check('B10 manager Expenses (Rig 1) lists "Due paid · Balaji Traders" ₹4,000', /Due paid · Balaji Traders/.test(t) && /4,000/.test(t), t.replace(/\n/g, ' '));
});
await finish();
