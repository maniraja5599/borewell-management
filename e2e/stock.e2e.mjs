// 3 Stock in a real phone-sized browser: Menu → Stock per rig (pipes, bits & hammers, diesel),
// Add purchase (size, − / +, cost, total, Expenses switch), Bills card when pipe is low.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/stock.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('stock');
const pad = (n) => String(n).padStart(2, '0');
const d = new Date();
const M = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const R1 = '00000000-0000-4000-8000-00000000bb01';
const R2 = '00000000-0000-4000-8000-00000000bb02';

async function seed(role) {
    await app((role, R1, R2) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false },
            { id: R2, name: 'Rig 2', bill_prefix: 'SN', is_default: false, active: true, archived: false }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: role === 'manager' ? {} : {},
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, R2);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app((M, R1, R2) => {
        const a = window.boreBillApp;
        const bill = (id, rigId, p7, p10) => ({ id, billNo: id, billDate: `${M}-02`, createdAt: `${M}-02T10:00:00Z`, custName: `Cust ${id}`, rigId,
            snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: 400, pvc7Length: p7, pvc10Length: p10 }, payments: [] });
        a.history = [bill('SM-1', R1, 60, 20), bill('SN-1', R2, 40, 0)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_stock', [
            { id: 's1', type: 'opening', date: `${M}-01`, casing1Ft: 400, casing2Ft: 40, rigId: R1, createdAt: 'x' },
            { id: 's2', type: 'purchase', date: `${M}-01`, casing1Ft: 200, casing2Ft: 0, casing1Pipes: 10, casing2Pipes: 0, cost1: 1820, cost2: 0, amount: 18200, note: 'KPN Traders', rigId: R2, createdAt: 'x' }
        ]);
        a.saveToStorage('borebill_tools', [
            { id: 't1', tool: 'bit', status: 'active', rigId: R1, purchasedOn: `${M}-01`, price: 9000 },
            { id: 't2', tool: 'hammer', status: 'active', rigId: R1, purchasedOn: `${M}-01`, price: 60000 }
        ]);
        a.saveToStorage('borebill_cash', [
            { id: 'c1', type: 'diesel', amount: 19000, litres: 200, rate: 95, date: `${M}-01`, rigId: R1, holderId: 'u1', createdAt: 'x', updatedAt: 'x' }
        ]);
    }, M, R1, R2);
    await wait(300);
}

await freshCompany();
await step('S1 owner: Bills card says Rig 1 10" pipes low', async () => {
    await seed('owner');
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
    const t = await app(() => { const l = document.getElementById('stockLowCard'); return l && !l.hidden ? l.innerText : ''; });
    check('S1 owner: Bills card says Rig 1 10" pipes low', /Rig 1/.test(t) && /low: 20 ft left/.test(t), t);
});
await step('S2 owner: Menu Stock tile opens Stock with 4 cards', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(500);
    const has = await app(() => { const b = [...document.querySelectorAll('.menu-tile')].find((x) => /^Stock/.test(x.innerText)); if (b) b.click(); return !!b && !!b.querySelector('.is-3d svg'); });
    await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check("S2 owner: Menu Stock tile opens Stock: pipes big (17 pipes / 340 ft), tools, diesel", has && /17 pipes/.test(t) && /340 ft/.test(t) && /20 ft/.test(t) && /Bits[\s\S]*1 in use[\s\S]*Hammers[\s\S]*1 in use/.test(t) && /200 L/.test(t) && /0\.5 L\/ft/.test(t), t.slice(0, 600));
    const fits = await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].every((e) => e.scrollWidth <= e.clientWidth + 1));
    check('S2b cards fit the phone width', fits);
    await p.screenshot({ path: `${OUT}/stock-rig1.png` });
});
await step('S3 owner: Rig 2 chip shows Rig 2 stock', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-chip')].find((x) => x.textContent === 'Rig 2').click()); await wait(300);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('S3 owner: Rig 2 chip shows Rig 2 stock', /160 ft/.test(t) && /0 in use/.test(t) && /0 L/.test(t), t.slice(0, 500));
    // Fix 15 Dec 2026: the card opens the rig picked here, not the bill's current rig (Rig 1).
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')][0].click()); await wait(400);
    const sub = await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.querySelector('.tt-head p, .tt-head small')?.textContent || '');
    check('S3b Rig 2 → Casing pipes opens Rig 2', /^Rig 2/.test(sub), sub);
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.querySelector('.is-close')?.click()); await wait(300);
});
await step('S4 Add purchase: size, + + , last cost, total, saves with Expenses', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((x) => /Add purchase/.test(x.innerText)).click()); await wait(400);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); s.querySelector('.sh-step-b[aria-label="One more"]').click(); }); await wait(150);
    await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); s.querySelector('.sh-step-b[aria-label="One more"]').click(); }); await wait(150);
    const t = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return `${s.querySelector('#shCount')?.value} ${s.innerText}`; });
    check('S4a form: 3 pipes, last time ₹1,820, total ₹5,460, stock after', /^3 /.test(t) && /pipes · 60 ft/.test(t) && /last time ₹1,820/.test(t) && /₹5,460/.test(t) && /Stock after: 220 ft/.test(t) && /KPN Traders/.test(t) && /Also add to Expenses/.test(t), t.slice(0, 700));
    await p.screenshot({ path: `${OUT}/stock-add.png` });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => /Save purchase/.test(x.innerText)).click()); await wait(500);
    const after = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('S4b saved: Rig 2 7" now 220 ft', /220 ft/.test(after), after.slice(0, 300));
});
await step('S5 diesel tab saves into Cash', async () => {
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((x) => /Add purchase/.test(x.innerText)).click()); await wait(400);
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.sh-tab')].find((x) => x.textContent === 'Diesel').click()); await wait(200);
    await p.type('[id^="dfLit"]', '50');
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((x) => /Save diesel/.test(x.innerText)).click()); await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('S5 diesel tab saves into Cash (Rig 2 shows 50 L)', /50 L/.test(t), t.slice(0, 500));
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('S7 bit at its warning size, hammer past its feet: Bills card, Bits page, Stock cards (owner 19 Dec 2026)', async () => {
    await app(() => {
        const a = window.boreBillApp;
        a.brand.hammerWarnFt = { '6.5': 400, '9': 400 }; a.saveToStorage('borebill_brand', a.brand);
        a.saveToStorage('borebill_tools', (a.loadFromStorage('borebill_tools', []) || []).map((t) => (t.id === 't1' ? { ...t, newMm: 160 } : t)));
        window.dispatchEvent(new CustomEvent('drillrig:tool-saved'));
    }); await wait(200);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(500);
    const card = await app(() => { const c = document.getElementById('toolLifeCard'); return c && !c.hidden ? c.innerText.replace(/\s+/g, ' ') : ''; });
    check('S7a Bills card: "Bit at your warning size … 160 mm", in the Reminders box', /Bit at your warning size/.test(card) && /160 mm/.test(card) && await app(() => !!document.getElementById('toolLifeCard')?.closest('#remindersBox')), card);
    await app(() => document.getElementById('toolLifeCard').click()); await wait(600);
    const t = await app(() => ({ title: [...document.querySelectorAll('.tt-sheet')].pop()?.querySelector('h2')?.textContent, txt: [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '', bars: [...document.querySelectorAll('.tl-life b')].map((b) => b.textContent) }));
    check('S7b opens Bits (only bits): mm bar "160", "Warning size" tag, no hammer', t.title === 'Bits' && /Warning size/.test(t.txt) && t.bars.includes('160') && !/Hammer/.test(t.txt.split('Distributors')[1] || ''), t);
    await p.screenshot({ path: `${OUT}/tool-life.png` });
    const probs = await popupProblems('Bits');
    check('S7c nothing overlapping in Bits', probs.length === 0, probs);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove())); await wait(200);
    await app(() => window.boreBillApp.openStock()); await wait(500);
    const cards = await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].map((c) => c.innerText.replace(/\s+/g, ' ')));
    check('S7d Stock: a Bits card ("1 at warning size") and a Hammers card ("1 past its feet")', cards.some((c) => /^Bits/.test(c) && /1 at warning size/.test(c)) && cards.some((c) => /^Hammers/.test(c) && /1 past its feet/.test(c)) && !cards.some((c) => /Bits & hammers/.test(c)), cards);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});
await step('S6 office without stock tick: no Stock tile, no Bills card', async () => {
    await seed('office');
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const card = await app(() => { const l = document.getElementById('stockLowCard'); return !!l && !l.hidden; });
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const tile = await app(() => [...document.querySelectorAll('.menu-tile')].some((x) => /^Stock/.test(x.innerText)));
    check('S6 office without stock tick: no Stock tile, no Bills card', !card && !tile, { card, tile });
});
await finish();
