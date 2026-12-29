// Stock round 2 (owner, 18 Dec 2026) in a phone-sized browser: opening stock first, pipes as the big
// number, cost per pipe needed (both doors), Other items stock (bills take it out, Adjust, warn),
// Pipe report, Diesel page.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/stockround2.e2e.mjs                         (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('stockround2');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const TODAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const top = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '').replace(/\s+/g, ' '));
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => x.offsetParent && r.test(x.innerText.replace(/\s+/g, ' ').trim())); if (b) b.click(); return !!b; }, re.source);
const card = (re) => app((src) => { const b = [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => new RegExp(src).test(x.innerText)); if (b) b.click(); return !!b; }, re.source);
const cardText = (re) => app((src) => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => new RegExp(src).test(x.innerText))?.innerText.replace(/\s+/g, ' ') || '', re.source);
const setVal = (sel, v) => app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v);
const closeTop = () => app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click());
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await freshCompany();
await app(() => { const a = window.boreBillApp; a.saveExtraItemPreset('End cap', 'nos', 300); a.saveExtraItemPreset('Welding', 'nos', 500); });

await step('X1 never counted: the first purchase asks how many pipes are on the rig now', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    const c = await cardText(/Casing pipes 7/);
    check('X1a card: "Tap to count the pipes on the rig", value —', /Tap to count the pipes on the rig/.test(c) && /—/.test(c), c);
    await clickIn(/^Add purchase$/); await wait(400);
    const t = await top();
    check('X1b "First, how many pipes are on the rig now?" with both sizes and the 0 button', /First, how many pipes are on the rig now\?/.test(t) && /7" PIPES ON THE RIG NOW/.test(t) && /10" PIPES ON THE RIG NOW/.test(t) && /No pipes on the rig now \(start at 0\)/.test(t), t.slice(0, 400));
    await clickIn(/^Save and add the purchase/); await wait(200);
    const err = await top();
    check('X1c nothing counted → asks to count (or tap No pipes)', /Count the pipes with \+/.test(err), err.slice(0, 200));
    for (let i = 0; i < 40; i++) await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.sh-step-b[aria-label="One more 7\\" pipe"]')?.click());
    const probs = await popupProblems('Add purchase');
    check('X1d nothing overlapping in the opening question', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/opening.png` });
    await clickIn(/^Save and add the purchase/); await wait(400);
    const t2 = await top();
    check('X1e saved: purchase form opens (40 pipes = 800 ft now)', /Opening stock saved\. Now add the purchase\./.test(t2) && /800 ft now/.test(t2) && /How many pipes/.test(t2), t2.slice(0, 400));
});

await step('X2 cost per pipe is needed; then 40 + 5 = 45 pipes, the big number', async () => {
    await setVal('#shCount', '5');
    await setVal('#shCost', '');
    await clickIn(/^Save purchase$/); await wait(200);
    const err = await top();
    check('X2a no cost → "Enter the cost per pipe."', /Enter the cost per pipe\./.test(err), err.slice(0, 200));
    await setVal('#shCost', '1850');
    await clickIn(/^Save purchase$/); await wait(500);
    const c = await cardText(/Casing pipes 7/);
    check('X2b card: "45 pipes" big, "900 ft" small', /45 pipes/.test(c) && /900 ft/.test(c), c);
    await p.screenshot({ path: `${OUT}/stock.png` });
});

await step('X3 Casing pipes page: a purchase without a cost is refused too', async () => {
    await card(/Casing pipes 7/); await wait(400);
    await app(() => [...document.querySelectorAll('.ps-acts button')].find((x) => x.querySelector('.ps-act-t')?.textContent.trim() === 'Purchase')?.click()); await wait(300);
    await setVal('#shCount', '2'); await setVal('#shCost', '');
    await clickIn(/^Save purchase$/); await wait(300);
    const msg = await top();
    check('X3 "Enter the cost per pipe."', /Enter the cost per pipe/.test(msg), msg.slice(0, 300));
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o, i) => { if (i) o.remove(); })); await wait(300);
});

await step('X4 Other items: pick from Rates › Other items (work is not offered), first count, bills take out', async () => {
    await card(/^\s*Other items/); await wait(400);
    await clickIn(/^Add stock$/); await wait(300);
    const chips = await app(() => [...document.querySelectorAll('.oi-add .sh-chip')].map((c) => c.textContent.trim()));
    check('X4a End cap offered, Welding (work) not', chips.includes('End cap') && !chips.includes('Welding'), chips);
    await app(() => [...document.querySelectorAll('.oi-add .sh-chip')].find((c) => c.textContent.trim() === 'End cap').click()); await wait(200);
    const t = await top();
    check('X4b first time: "HOW MANY END CAPS ARE ON THE RIG NOW?"', /HOW MANY END CAPS ARE ON THE RIG NOW\?/.test(t), t.slice(0, 400));
    await setVal('#oiQty', '10');
    await app(() => document.querySelector('.oi-save').click()); await wait(400);
    await app((TODAY) => {
        const a = window.boreBillApp;
        a.history = [{ id: 'b-ec', billNo: 'SM-9', billDate: TODAY, createdAt: `${TODAY}T10:00:00Z`, custName: 'Kumar',
            snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: 300, pvc7Length: 100, pvc10Length: 0, extraItems: [{ name: 'End cap', qty: 2, unit: 'nos', rate: 300, amount: 600 }] }, payments: [] }, ...a.history];
        a.saveToStorage('borebill_history', a.history);
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
    }, TODAY); await wait(400);
    const row = await app(() => document.querySelector('.oi-row')?.innerText.replace(/\s+/g, ' ') || '');
    check('X4c End cap 10 − 2 on a final bill = 8, "used 2 this month"', /End cap/.test(row) && /used 2 this month/.test(row) && /\b8\b/.test(row), row);
    await p.screenshot({ path: `${OUT}/other-items.png` });
});

await step('X5 item page: Adjust and Warn when below', async () => {
    await app(() => document.querySelector('.oi-row').click()); await wait(400);
    await clickIn(/^Adjust$/); await wait(200);
    await setVal('#adjItemReal', '7');
    await app(() => { [...document.querySelectorAll('.adj-why button')].find((b) => b.textContent === 'Damaged').click(); document.querySelector('.adj-save').click(); }); await wait(400);
    await closeTop(); await wait(300);
    const t = await top();
    check('X5a "7 left", an "Adjusted −1" entry with why', /7 left/.test(t) && /Adjusted/.test(t) && /Damaged/.test(t) && /−1|-1/.test(t), t.slice(0, 500));
    await setVal('#oiLow', '8');
    await app(() => document.querySelector('.oi-low-save').click()); await wait(400);
    const probs = await popupProblems('Other items');
    check('X5b nothing overlapping in the item page', probs.length === 0, probs);
    await closeTop(); await wait(300);
    const row = await app(() => document.querySelector('.oi-row')?.innerText.replace(/\s+/g, ' ') || '');
    const warn = await app(() => document.querySelector('.oi-row')?.classList.contains('is-warn'));
    check('X5c row warns "low · below 8"', warn && /low · below 8/.test(row), row);
    await closeTop(); await wait(300);
    const c = await cardText(/^\s*Other items/);
    check('X5d Stock card: "1 low · End cap 7", "1 item"', /1 low · End cap 7/.test(c) && /1 item/.test(c), c);
});

await step('X6 Pipe report: bought, used in bills, per bore, left now; month chips', async () => {
    await app(() => document.querySelector('.tt-sheet .sh-report').click()); await wait(400);
    const t = await top();
    const chips = await app(() => [...document.querySelectorAll('.tt-sheet .sh-chip')].length);
    // bought 5 × ₹1,850; the bill used 100 ft = 5 pipes; 45 − 5 = 40 left
    check('X6a "Bought 5 pipes ₹9,250", "Used in bills 5 pipes 1 bore", "Per bore 5 pipes", "Left now 40 pipes"', /Bought 5 pipes ₹9,250/.test(t) && /Used in bills 5 pipes 1 bore/.test(t) && /Per bore 5 pipes/.test(t) && /Left now 40 pipes/.test(t) && chips === 4, { t: t.slice(0, 500), chips });
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-chip')][1].click()); await wait(300);
    const t2 = await top();
    check('X6b last month: nothing bought', /Bought 0 pipes ₹0/.test(t2), t2.slice(0, 300));
    await p.screenshot({ path: `${OUT}/report.png` });
    await closeTop(); await wait(300);
});

await step('X7 Diesel card opens the Diesel page: this month and the fills', async () => {
    await app((TODAY) => {
        const a = window.boreBillApp;
        a.saveToStorage('borebill_cash', [{ id: 'cd1', type: 'diesel', date: TODAY, litres: 400, rate: 95, amount: 38000, source: 'bunk', bunk: 'IOC Mohanur', paidBy: 'cash', holderId: 'me', createdAt: `${TODAY}T06:00:00Z` }]);
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
    }, TODAY); await wait(300);
    const c = await cardText(/Diesel ·/);
    await card(/Diesel ·/); await wait(400);
    const t = await top();
    check('X7a card 400 L; page: TANKS NOW, Litres 400 L, Amount ₹38,000, Per ft 1.33 L, the fill', /400 L/.test(c) && /^Diesel/.test(t) && /TANKS NOW/.test(t) && /Litres 400 L/.test(t) && /Amount ₹38,000/.test(t) && /Per ft 1\.33 L/.test(t) && /Not marked/.test(t) && /IOC Mohanur/.test(t), { c, t: t.slice(0, 600) });
    const probs = await popupProblems('Diesel');
    check('X7b nothing overlapping in the Diesel page', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/diesel.png` });
    await clickIn(/^Add diesel$/); await wait(400);
    const t2 = await top();
    check('X7c Add diesel opens the diesel form', /^Add purchase/.test(t2) && /LITRES/i.test(t2), t2.slice(0, 200));
    await closeAll();
});

await finish();
