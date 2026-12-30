// Stock add made easy (owner, 19 Dec 2026), in a phone-sized browser:
//   type the pipe count (no 40 taps), one count box everywhere, Casing pipes page shows only
//   "Count pipes on the rig" on a new rig and "Adjust" saves the difference,
//   Add purchase › Other items tab (with the cost per piece), one Save on the bit purchase.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/stockadd.e2e.mjs                           (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('stockadd');

const top = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '').replace(/\s+/g, ' '));
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => x.offsetParent && r.test(x.innerText.replace(/\s+/g, ' ').trim())); if (b) b.click(); return !!b; }, re.source);
const card = (re) => app((src) => { const b = [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => new RegExp(src).test(x.innerText)); if (b) b.click(); return !!b; }, re.source);
const cardText = (re) => app((src) => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => new RegExp(src).test(x.innerText))?.innerText.replace(/\s+/g, ' ') || '', re.source);
/** Type into a box like a person: focus, clear, type (real key presses). */
async function typeBox(sel, value) {
    const ok = await app((sel) => { const i = [...document.querySelectorAll(sel)].pop(); if (!i) return false; i.focus(); i.select(); return true; }, sel);
    if (!ok) return false;
    await p.keyboard.press('Backspace');
    await p.keyboard.type(String(value));
    await wait(120);
    return true;
}
const val = (sel) => app((sel) => [...document.querySelectorAll(sel)].pop()?.value ?? null, sel);
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
/** Empty the stock list (a new rig with nothing counted). */
const clearStock = () => app(() => { window.boreBillApp.saveToStorage('borebill_stock', []); window.dispatchEvent(new CustomEvent('drillrig:stock-changed')); });

await freshCompany();
await app(() => { const a = window.boreBillApp; a.saveExtraItemPreset('End cap', 'nos', 300); a.saveExtraItemPreset('MS pipe', 'nos', 900); });

await step('A1 Add purchase on a new rig: type 40 pipes (no 40 taps), then the purchase', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await clickIn(/^Add purchase$/); await wait(400);
    check('A1a opening count is a box you can type in', await typeBox('#shOpen_casing1', 40), 'no #shOpen_casing1');
    const t = await top();
    check('A1b typed 40 → "pipes · 800 ft" at once', /pipes · 800 ft/.test(t), t.slice(0, 300));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.sh-step-b[aria-label="One more 7\\" pipe"]').click()); await wait(150);
    check('A1c + still works: 41', await val('#shOpen_casing1') === '41', await val('#shOpen_casing1'));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.sh-step-b[aria-label="One less 7\\" pipe"]').click()); await wait(150);
    const probs = await popupProblems('Add purchase · opening');
    check('A1d nothing overlapping', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/opening-typed.png` });
    await clickIn(/^Save and add the purchase/); await wait(400);
    const t2 = await top();
    check('A1e saved 40 = 800 ft; purchase form open', /Opening stock saved/.test(t2) && /800 ft now/.test(t2), t2.slice(0, 300));
    await typeBox('#shCount', 20);
    await typeBox('#shCost', 1850);
    const t3 = await top();
    check('A1f typed 20 pipes × ₹1,850 → total ₹37,000, stock after 1,200 ft', /Total\s+₹37,000/.test(t3) && /Stock after: 1,200 ft/.test(t3), t3.slice(0, 500));
    await p.screenshot({ path: `${OUT}/purchase-typed.png` });
    await clickIn(/^Save purchase$/); await wait(500);
    const c = await cardText(/Casing pipes 7/);
    check('A1g Stock: 60 pipes', /60 pipes/.test(c) && /1,200 ft/.test(c), c);
});

await step('B1 Casing pipes page, new rig: only "Count pipes on the rig"', async () => {
    await closeAll();
    await clearStock(); // a new rig: nothing counted
    await app(() => window.boreBillApp.openStock()); await wait(300);
    await card(/Casing pipes 7/); await wait(400);
    const t = await top();
    const btns = await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()));
    check('B1a "Count pipes on the rig" shown, no Purchase / Opening stock buttons', btns.includes('Count pipes on the rig') && !btns.includes('Purchase') && !btns.includes('Opening stock'), btns);
    await clickIn(/^Count pipes on the rig$/); await wait(300);
    const t2 = await top();
    check('B1b the count form: "First, how many pipes are on the rig now?", note is "Optional" (no supplier)', /First, how many pipes are on the rig now\?/.test(t2) && await app(() => document.querySelector('#psNoteopening')?.placeholder) === 'Optional', t2.slice(0, 300));
    await typeBox('#psA1opening', 30);
    check('B1c typed 30 → 600 ft', /600 ft/.test(await top()), (await top()).slice(0, 300));
    const probs = await popupProblems('Casing pipes · count');
    check('B1d nothing overlapping', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/page-count.png` });
    await clickIn(/^Save the count$/); await wait(400);
    const btns2 = await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.innerText.trim().split('\n')[0]));
    check('B1e after counting: Purchase and one Adjust', ['Purchase', 'Adjust'].every((x) => btns2.includes(x)) && !btns2.includes('Count again') && !btns2.includes('Adjustment'), btns2);
    check('B1f 600 ft on the page', /600 ft/.test(await top()), (await top()).slice(0, 200));
});

await step('B2 Adjust saves the difference (not a second opening)', async () => {
    await clickIn(/^Adjust\b/); await wait(300);
    check('B2a starts at what the app has: 30, nothing to change yet', await val('#adjPipeReal') === '30' && /Nothing to change/.test(await top()), await val('#adjPipeReal'));
    await typeBox('#adjPipeReal', 28);
    check('B2b "2 pipes less", why is needed', /2 pipes less than the app says/.test(await top()) && await app(() => document.querySelector('.adj-save').disabled && document.querySelector('.adj-save').textContent === 'Choose why'), (await top()).slice(0, 300));
    await clickIn(/^Lost$/); await clickIn(/^Save 28 pipes$/); await wait(400);
    check('B2c "Saved: 30 pipes → 28 pipes. Lost."', /Saved: 30 pipes → 28 pipes\. Lost\. Today, by you\./.test(await top()), (await top()).slice(0, 400));
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(300);
    const t = await top();
    check('B2d 560 ft now; the row says Adjusted: -2 pipes · -40 ft · Lost', /560 ft/.test(t) && /Adjusted · /.test(t) && /-2 pipes · -40 ft/.test(t) && /Lost/.test(t), t.slice(0, 500));
});

await step('C1 Add purchase › Other items tab', async () => {
    await closeAll();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    await clickIn(/^Add purchase$/); await wait(300);
    const tabs = await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sh-tab')].map((x) => x.textContent));
    check('C1a tabs with pictures: Pipes · Bit · Hammer · Diesel · Other', JSON.stringify(tabs) === JSON.stringify(['Pipes', 'Bit', 'Hammer', 'OB hammer', 'Diesel', 'Other']), tabs);
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sh-tab')].find((x) => x.textContent === 'Other').click()); await wait(300);
    await clickIn(/^End cap$/); await wait(200);
    const t = await top();
    check('C1b first time: "HOW MANY END CAPS ARE ON THE RIG NOW?", no Cancel', /HOW MANY END CAPS ARE ON THE RIG NOW\?/.test(t) && !/Cancel/.test(t), t.slice(0, 300));
    await typeBox('#oiQty', 10);
    await clickIn(/^Save$/); await wait(400);
    const t2 = await top();
    check('C1c saved, still on Add purchase', /End cap: 10 on the rig now/.test(t2) && /Add purchase|Other items/.test(t2), t2.slice(0, 200));
    await clickIn(/^End cap$/); await wait(200);
    await typeBox('#oiQty', 5);
    await typeBox('#oiCost', 300);
    const t3 = await top();
    check('C1d bought 5 × ₹300 = ₹1,500 shown', /HOW MANY END CAPS BOUGHT\?/.test(t3) && /5 × ₹300 = ₹1,500/.test(t3), t3.slice(0, 400));
    const probs = await popupProblems('Add purchase · Other items');
    check('C1e nothing overlapping (5 tabs)', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/items-tab.png` });
    await clickIn(/^Save stock$/); await wait(400);
    await closeAll();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    const c = await cardText(/Other items/);
    check('C1f Stock: End cap 15', /End cap 15\b/.test(c), c);
    await card(/Other items/); await wait(300);
    await app(() => document.querySelector('.tt-sheet:last-of-type .oi-row')?.click() || [...document.querySelectorAll('.oi-row')].pop()?.click()); await wait(400);
    const t4 = await top();
    check('C1g item page entry shows 5 × ₹300 = ₹1,500', /5 × ₹300 = ₹1,500/.test(t4), t4.slice(0, 500));
    await clickIn(/^Adjust$/); await wait(300);
    check('C1h Adjust: starts at 15', await val('#adjItemReal') === '15', await val('#adjItemReal'));
});

await step('C2 ✏️ / 🗑 on an Other items entry', async () => {
    const openItem = async () => {
        await closeAll();
        await app(() => window.boreBillApp.openStock()); await wait(300);
        await card(/Other items/); await wait(300);
        await app(() => [...document.querySelectorAll('.oi-row')].pop()?.click()); await wait(400);
    };
    await openItem();
    const icons = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { ed: s.querySelectorAll('.tt-ra-edit').length, del: s.querySelectorAll('.tt-ra-del').length }; });
    check('C2a each entry has ✏️ and 🗑 (owner)', icons.ed >= 2 && icons.del >= 2, icons);
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-ra-edit').click()); await wait(300);
    check('C2b ✏️ opens the entry filled in (5)', await val('[id^="oiEq"]') === '5', await val('[id^="oiEq"]'));
    await typeBox('[id^="oiEq"]', 6);
    await clickIn(/^Save changes$/); await wait(400);
    await closeAll();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    check('C2c edited 5 → 6: End cap 16', /End cap 16\b/.test(await cardText(/Other items/)), await cardText(/Other items/));
    await openItem();
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-ra-del').click()); await wait(400);
    const confirmed = await app(() => { const b = [...document.querySelectorAll('button')].filter((x) => x.offsetParent && x.innerText.trim() === 'Delete').pop(); if (b) b.click(); return !!b; });
    await wait(400);
    await closeAll();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    check('C2d 🗑 asks, then deletes: End cap 10', confirmed && /End cap 10\b/.test(await cardText(/Other items/)), await cardText(/Other items/));
});

await step('D1 Bit purchase: one Save at the bottom, ✕ in the head', async () => {
    await closeAll();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    await clickIn(/^Add purchase$/); await wait(300);
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sh-tab')].find((x) => x.textContent === 'Bit').click()); await wait(400);
    const r = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { head: !!s.querySelector('.tt-head-save'), close: !!s.querySelector('.tt-head .is-close'), bottom: [...s.querySelectorAll('button')].filter((b) => /^\s*Save/.test(b.innerText)).length === 1, title: s.querySelector('h2')?.textContent }; });
    check('D1a "New purchase": no Save in the head, ✕ there, one Save at the bottom', r.title === 'New purchase' && !r.head && r.close && r.bottom, r);
    await p.screenshot({ path: `${OUT}/buybill.png` });
});

await step('E1 360 px phone: the count box fits', async () => {
    await closeAll();
    await p.setViewport({ width: 360, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await clearStock();
    await app(() => window.boreBillApp.openStock()); await wait(300);
    await clickIn(/^Add purchase$/); await wait(300);
    await typeBox('#shOpen_casing1', 120);
    const fit = await app(() => { const b = [...document.querySelectorAll('.sh-step')].pop(); const r = b.getBoundingClientRect(); const kids = [...b.children].map((k) => k.getBoundingClientRect()); return kids.every((k) => k.left >= r.left - 1 && k.right <= r.right + 1) && r.right <= window.innerWidth; });
    check('E1a box, number and − / + inside the row at 360 px', fit);
    const probs = await popupProblems('Add purchase 360');
    check('E1b nothing overlapping at 360 px', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/w360.png` });
});

await finish();
