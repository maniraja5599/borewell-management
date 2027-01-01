// Add purchase, new look (owner's pick A, 1 Jan 2027), in a phone-sized browser: "What did you buy?" with six pictures,
// "Buy the same again", one page for each thing in one order, the shop of last time already on, Paid in full / Part paid /
// Pay later, asked once "were some there already?", and what was typed is there again after another page.
//   npx vite preview --port 4173   +   node e2e/purchase.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('purchase');
const store = (k, v) => app((k, v) => window.boreBillApp.saveToStorage(k, v), k, v);
const load = (k) => app((k) => window.boreBillApp.loadFromStorage(k, []), k);
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const open = async (o = {}) => { await closeAll(); await app((o) => window.boreBillApp.openPurchase(o), o); await wait(350); };
/** Tap a button of the popup by its words, or by a selector. */
const tap = async (what, sel = 'button') => { const ok = await app((src, sel) => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); const b = [...s.querySelectorAll(sel)].find((x) => x.getClientRects().length && new RegExp(src).test(x.innerText.replace(/\s+/g, ' ').trim())); b?.click(); return !!b; }, what.source, sel); await wait(200); return ok; };
const put = async (sel, v) => { const ok = await app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); if (!i || !i.getClientRects().length) return false; i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return true; }, sel, String(v)); await wait(120); return ok; };
const val = (sel) => app((sel) => [...document.querySelectorAll(sel)].pop()?.value, sel);
const foot = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.by-foot')?.innerText.replace(/\s+/g, ' ') || '');
const on = (pk) => app((pk) => [...document.querySelectorAll('.tt-sheet')].pop().querySelector(`[data-pk="${pk}"] .is-on`)?.innerText.replace(/\s+/g, ' ') || '', pk);
const shot = async (n) => { await p.screenshot({ path: `${OUT}/${n}.png` }); };
/** Every width: nothing cut, nothing sideways, buttons a finger can hit. */
const fits = async (name) => {
    for (const w of [360, 411]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(150);
        const bad = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { wide: s.scrollWidth > s.clientWidth + 1, cut: [...s.querySelectorAll('button b, button span, small, strong, label')].filter((x) => x.getClientRects().length && x.scrollWidth > x.clientWidth + 1 && x.clientWidth).map((x) => x.innerText).slice(0, 5), low: [...s.querySelectorAll('.tt-body button')].filter((x) => x.getClientRects().length && x.offsetHeight < 43).map((x) => x.innerText).slice(0, 5) }; });
        check(`${name}: fits ${w}`, !bad.wide && !bad.cut.length && !bad.low.length, bad);
        await shot(`${name}-${w}`);
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(100);
    const probs = await popupProblems(name);
    check(`${name}: popup ok`, !probs.length, probs);
};

await freshCompany();
await step('A New company: six pictures, pipes ask once what was there', async () => {
    await open();
    const t = await top();
    check('A1 six things, nothing to buy again yet', (await app(() => [...document.querySelectorAll('.by-tile')].map((x) => x.dataset.buy).join())) === 'pipes,diesel,bit,hammer,ob,items' && !/same again/.test(t) && /Not counted yet/.test(t), t);
    await fits('a1-first');
    await tap(/^Casing pipes/); await fits('a2-pipes-new');
    check('A2 asks once for both sizes, starts at 0', /Were pipes on the rig already\?/.test(await top()) && await val('#shOpen_casing1') === '0' && await val('#shOpen_casing2') === '0', await top());
    await tap(/^Save$/); check('A3 no price: said, nothing saved', /Enter the price of one pipe/.test(await top()) && !(await load('borebill_stock')).length, await top());
    await put('#shCount', 10); await put('#shCost', 1850); await put('#shOpen_casing1', 12); await put('#shOpen_casing2', 4);
    check('A4 bar: 10 pipes, cash ₹18,500; after this 22 pipes', /10 pipes, cash ₹18,500/.test(await foot()) && /After this: 22 pipes, 440 ft/.test(await top()), [await foot(), await top()]);
    await tap(/^\+ New$/); await app(() => { const i = document.getElementById('dlName'); i.value = 'Sri Pipes'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await tap(/^Save$/); await wait(200);
    check('A5 a new shop is on at once', await on('shop') === 'Sri Pipes', await on('shop'));
    await app(() => { const b = [...document.querySelectorAll('.sh-save')].pop(); b.click(); b.click(); }); await wait(400);
    const s = await load('borebill_stock'); const c = await load('borebill_cash');
    check('A6 two quick taps: one purchase + one first count, one Expenses entry', s.length === 2 && s.find((e) => e.type === 'opening').casing1Pipes === 12 && s.find((e) => e.type === 'opening').casing2Pipes === 4 && s.find((e) => e.type === 'purchase').amount === 18500 && s.find((e) => e.type === 'purchase').dealer === 'Sri Pipes' && c.length === 1 && c[0].amount === 18500 && c[0].paidBy === 'cash', { s, c });
});
await step('B Next time: filled in, part paid, pay later', async () => {
    await open();
    check('B1 22 pipes left, "Buy the same again" with 10 pipes', /7" 22, 10" 4/.test(await top()) && /7" pipe, 10 pipes Sri Pipes, ₹1,850 each/.test(await top()), await top());
    await fits('b1-first');
    await tap(/^Casing pipes/);
    check('B2 not asked again; last price and shop are there', !/on the rig already/.test(await top()) && await val('#shCost') === '1850' && await on('shop') === 'Sri Pipes', await top());
    await tap(/^10"/); check('B3 10": 4 pipes left', /4 pipes left/.test(await on('shSize')), await on('shSize'));
    await put('#shCount', 5); await put('#shCost', 2400);
    await tap(/^Part paid$/); await tap(/^UPI$/);
    await tap(/^Save$/); check('B4 part paid with nothing typed: asked', /Type how much you paid now/.test(await top()), await top());
    await put('#shPaid', 20000); await tap(/^Save$/); check('B5 more than the total: said', /more than the total/.test(await top()), await top());
    await put('#shPaid', 5000); check('B6 the rest is told', /₹7,000 to pay later/.test(await top()) && /5 pipes, ₹5,000 UPI, rest later ₹12,000/.test(await foot()), await foot());
    await tap(/^Bill number$/); await put('#shBill', 'A-118'); await fits('b2-pipes');
    await tap(/^Save$/); await wait(300);
    const e = (await load('borebill_stock'))[0]; const c = (await load('borebill_cash'))[0];
    check('B7 saved: pay later, bill number, ₹5,000 by UPI', e.payLater === true && e.billNo === 'A-118' && e.casing2Pipes === 5 && c.amount === 5000 && c.paidBy === 'upi' && c.dealerPay === true, { e, c });
    await open({ tab: 'pipes' }); check('B8 what is owed there is told', /₹7,000 to pay here already/.test(await top()), await top());
    await put('#shCount', 1); await tap(/^Sri Pipes$/); await tap(/^Pay later$/); await tap(/^Save$/);
    check('B9 pay later needs the shop', /Choose who you bought from/.test(await top()) && (await load('borebill_stock')).length === 3, await top());
    check('B10 pay later: no Cash / UPI / Bank', await app(() => !document.querySelector('[data-pk="how"]').getClientRects().length));
});
await step('C Bit, hammer: brand buttons, one more, again', async () => {
    await store('borebill_tools', [{ id: 't1', tool: 'bit', code: 'KB-1', brand: 'Mission', from: 'Kumar Traders', status: 'active', rigId: 'local', purchasedOn: '2026-12-01', price: 9200, createdAt: '2026-12-01T10:00:00Z' }]);
    await open(); await tap(/^Bit /);
    check('C1 Mission is on, 9200, the shop of last time', await on('brand') === 'Mission' && await val('#bbPrice') === '9200' && await on('shop') === 'Kumar Traders', [await on('brand'), await on('shop')]);
    check('C2 the size and the brand box are folded', await app(() => !document.getElementById('bbMm').getClientRects().length && !document.getElementById('bbBrand').getClientRects().length) && /New size 165 mm/.test(await top()), await top());
    await put('#bbCode', 'KB-7'); await fits('c1-bit'); await tap(/One more bit/);
    check('C3 one in the list, the number is empty', await app(() => document.querySelectorAll('.bb-it').length) === 1 && await val('#bbCode') === '');
    await put('#bbCode', 'KB-8'); await tap(/^\+ New$/, '[data-pk="brand"] button'); await put('#bbBrand', 'Atlas'); await put('#bbPrice', 8000);
    check('C4 bar: 2 bits, cash ₹17,200', /2 bits, cash ₹17,200/.test(await foot()), await foot());
    await fits('c2-bit-two');
    await tap(/Bought something else/); check('C5 back on the first page', /What did you buy\?/.test(await top()), await top());
    await tap(/^Bit /); check('C6 all of it is still there', await app(() => document.querySelectorAll('.bb-it').length) === 1 && await val('#bbCode') === 'KB-8' && await val('#bbBrand') === 'Atlas' && await val('#bbPrice') === '8000', [await val('#bbBrand'), await val('#bbPrice')]);
    await app(() => [...document.querySelectorAll('.bb-go')].pop().click()); await wait(400);
    const t = await load('borebill_tools'); check('C7 two bits saved, one Expenses entry', t.length === 3 && (await load('borebill_cash'))[0].amount === 17200, t.length);
    check('C8 asks for a hammer from there', /Bought a hammer there too\?/.test(await top()), await top());
    await open(); check('C9 again: the bits by brand', /Bit, Atlas/.test(await top()) && /Bit, Mission/.test(await top()), await top());
    await tap(/^Again$/); check('C10 "Again" opens the page filled in', await val('#bbBrand') === 'Atlas' && await val('#bbPrice') === '8000' && await val('#bbCode') === '', [await val('#bbBrand'), await val('#bbPrice')]);
    await open({ tab: 'ob' }); await fits('c3-ob');
    check('C11 OB hammer: no bit words, brand to type', /Buy an OB hammer/.test(await top()) && !/New size/.test(await top()) && await app(() => !!document.getElementById('bbBrand').getClientRects().length), await top());
    await put('#bbBrand', 'Numa'); await put('#bbPrice', 85000); await tap(/One more OB hammer/); check('C12 two hammers without a number count as two', /2 OB hammers, cash ₹1,70,000/.test(await foot()), await foot());
});
await step('D Diesel and other items', async () => {
    await store('borebill_vehicles', [{ id: 'v1', type: 'rig', rigId: 'local', number: 'TN 1', tank: 300 }]);
    await open(); await tap(/^Diesel/); await fits('d1-diesel');
    await put('[id^=dfLit]', 100); await put('[id^=dfRate]', 94.5);
    check('D1 bar: 100 L, cash ₹9,450', /100 L, cash ₹9,450/.test(await foot()), await foot());
    await tap(/^Discount$/); await put('[id^=dfDisc]', 1); check('D2 a discount is told and taken off', /Discount 100 L × ₹1.00/.test(await top()) && /₹9,350/.test(await foot()), [await foot(), await top()]);
    await fits('d2-diesel'); await tap(/^\+ New$/); await put('[id^=dfBunk]', 'HP Omalur'); await tap(/^UPI$/); await tap(/^Save$/); await wait(300);
    const d = (await load('borebill_cash'))[0]; check('D3 saved with bunk and UPI', d.type === 'diesel' && d.litres === 100 && d.amount === 9350 && d.bunk === 'HP Omalur' && d.paidBy === 'upi', d);
    await app(() => { const a = window.boreBillApp; a.getExtraItemPresets = () => [{ name: 'End cap', unit: 'nos', rate: 300 }, { name: 'MS pipe', unit: 'ft', rate: 250 }]; });
    await open(); await tap(/^Other item/); await tap(/^End cap$/);
    await put('#oiQty', 5); await put('#oiCost', 300); await put('#oiHad', 10);
    check('D4 bar: 5, cash ₹1,500; after this 15', /5 End cap, cash ₹1,500/.test(await foot()) && /After this: 15 on the rig/.test(await top()), [await foot(), await top()]);
    await fits('d3-item'); await tap(/^Save$/); await wait(300);
    const s = (await load('borebill_stock')).filter((e) => e.type === 'item'); check('D5 the purchase and the first count', s.length === 2 && s.some((e) => e.kind === 'opening' && e.qty === 10) && s.some((e) => e.kind === 'purchase' && e.qty === 5), s);
    check('D6 stays open for the next item', /End cap: 5 added/.test(await top()), await top());
});
await step('E More rigs, many shops, phone back, staff without Expenses', async () => {
    await app(() => { const rigs = ['Rig 1', 'Rig 2'].map((name, i) => ({ id: `00000000-0000-4000-8000-0000000000a${i}`, name, bill_prefix: 'S', is_default: !i, active: true, archived: false })); localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan', role: 'office', perms: { stock: true }, rigs, companies: [], invites: [], currentRigId: rigs[0].id, updatedAt: Date.now() })); });
    await store('borebill_dealers', ['Sri Pipes', 'Kumar Traders and Drilling Tools', 'Balaji', 'Anbu'].map((name, i) => ({ id: `d${i}`, name, sells: ['pipe'] })));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    await open({ askRig: true });
    check('E1 no Expenses tick: no diesel picture; the rig is asked', await app(() => !document.querySelector('[data-buy="diesel"]') && [...document.querySelectorAll('.tt-sheet')].pop().innerText.includes('Rig 2')), await top());
    await tap(/^Casing pipes/); await tap(/^Rig 2$/, 'label, button'); await fits('e1-two-rigs');
    check('E2 only Paid / Pay later', await app(() => [...document.querySelectorAll('[data-pk="when"] button')].map((x) => x.innerText).join()) === 'Paid,Pay later' && await app(() => !document.querySelector('[data-pk="how"]')?.getClientRects().length), await top());
    await tap(/^All shops$/); await wait(300); check('E3 all shops in a list', /Balaji/.test(await top()) && /Add dealer/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.tt-pick')].find((x) => /Anbu/.test(x.innerText)).click()); await wait(300); check('E4 Anbu is on', await on('shop') === 'Anbu', await on('shop'));
    await p.goBack(); await wait(300); check('E5 phone back: the first page, not closed', /What did you buy\?/.test(await top()), await top());
    await p.goBack(); await wait(300); check('E6 back again: closed', await app(() => !document.querySelector('.tt-sheet')));
});
await finish();
