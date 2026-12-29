// v2.86.0 (owner picks 16 Dec 2026) in a phone-sized browser:
//   Bits & Hammers: hammer "Serviced" (parts, cost → Expenses · Service), "service every N ft"
//   (empty = no reminder) → "Service due" tag + Bills 🔔 card; bit: no "Sharpened" (owner 19 Dec 2026); Work details starts
//   from the new size. Work details: "Compressor hour meter", only Operator workers.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/care.e2e.mjs                                (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('care');
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = ymd(new Date());
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
const sheets = () => app(() => [...document.querySelectorAll('.tt-sheet h2')].map((h) => h.textContent));
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a, label')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const type = (sel, v) => app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v);
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
const openRow = (re) => app((src) => { const r = [...document.querySelectorAll('.tt-sheet .tt-item .tt-row')].find((x) => new RegExp(src).test(x.innerText)); r?.click(); return !!r; }, re.source);
const rowBody = (re) => app((src) => [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => new RegExp(src).test(x.querySelector('.tt-row').innerText))?.innerText || '', re.source);
const openBits = async (kind = 'Hammers') => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app((k) => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => new RegExp(`^${k}`).test(x.innerText.trim())).click(), kind); await wait(500);
};

await freshCompany();
await app((TODAY) => {
    const a = window.boreBillApp;
    const w = (id, name, type) => ({ id, name, code: id.toUpperCase(), type, status: 'active', rigId: null, wages: [{ from: '2026-01-01', perDay: 800 }], createdAt: '2026-11-01T00:00:00Z' });
    a.saveToStorage('borebill_workers', [w('w1', 'Kumar', 'operator'), w('w2', 'Ravi', 'helper'), w('w3', 'Selvam', 'operator')]);
    a.saveToStorage('borebill_cash', []);
    a.saveToStorage('borebill_tools', [
        { id: 'b1', tool: 'bit', size: '6.5', code: 'KB-1023', brand: 'Kingdream', status: 'active', purchasedOn: '2026-10-01', rigId: 'local', price: 9200, newMm: 165 },
        { id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7', status: 'active', purchasedOn: '2026-09-01', rigId: 'local', price: 38000 }
    ]);
    const bill = (id, no, day, ft, work) => ({ id, billNo: no, billDate: day, createdAt: `${day}T10:00:00Z`, custName: `C${no}`, snapshot: { docType: 'INVOICE', totalDepth: ft, grandTotal: 60000 }, payments: [], ...(work ? { work } : {}) });
    a.history = [
        bill('f1', 'SM-1', '2026-11-10', 800, { v: 1, operatorId: 'w1', compStart: 1000, compEnd: 1008, hammerId: 'h1', bits: [{ toolId: 'b1', mm: 163 }] }),
        bill('f2', 'SM-2', '2026-11-20', 700, { v: 1, operatorId: 'w1', compStart: 1008, compEnd: 1015, hammerId: 'h1', bits: [{ toolId: 'b1', mm: 161 }] }),
        bill('f3', 'SM-3', TODAY, 600, null)
    ];
    a.saveToStorage('borebill_history', a.history);
}, TODAY);
await wait(300);

await step('C1 hammer: "Serviced" button, no reminder until the owner sets every N ft', async () => {
    await openBits();
    await openRow(/Mission/); await wait(300);
    const b = await rowBody(/Mission/);
    check('C1 hammer shows "2,100 ft since it was bought" and a Serviced button; no "Service due"', /2,100 ft since it was bought/.test(b) && /Serviced/.test(b) && !/Service due/.test(b), b.slice(0, 500));
    const card = await app(() => document.getElementById('hammerServiceCard')?.hidden);
    check('C1b no Bills card while "every N ft" is empty (owner pick 8)', card === true, card);
});
await step('C2 set "Service a hammer every 2,000 ft" → Service due tag + Bills 🔔 card', async () => {
    await app(() => document.querySelector('.tt-sheet details.tt-fold summary')?.click()); await wait(200);
    const lbl = await app(() => [...document.querySelectorAll('.tt-sheet details.tt-fold summary')].map((s) => s.innerText.trim()));
    await type('#tlLimSvc', '2000');
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('details.tt-fold button')].find((b) => /^Save$/.test(b.innerText.trim())).click()); await wait(500);
    const pill = await app(() => [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => /Mission/.test(x.querySelector('.tt-row').innerText))?.querySelector('.tt-row').innerText);
    const card = await app(() => { const c = document.getElementById('hammerServiceCard'); return { hidden: c?.hidden, txt: c?.innerText.replace(/\s+/g, ' ') }; });
    check('C2 "Hammer feet & service" saved: hammer tagged "Service due"', lbl.some((x) => /Hammer feet & service/.test(x)) && /Service due/.test(pill || ''), { lbl, pill });
    check('C2b Bills card "Hammer service due: … 2,100 ft since it was bought"', card.hidden === false && /Hammer service due: 6\.5″ Mission.* · 2,100 ft since it was bought/.test(card.txt), card);
});
await step('C3 Serviced popup: Piston + ₹4,500 → saved, Expenses · Service, due gone', async () => {
    await openRow(/Mission/); await wait(200);
    await app(() => { const it = [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => /Mission/.test(x.querySelector('.tt-row').innerText)); if (it.querySelector('.tt-item-body').hidden) it.querySelector('.tt-row').click(); }); await wait(200);
    await app(() => { const it = [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => /Mission/.test(x.querySelector('.tt-row').innerText)); [...it.querySelectorAll('.tt-item-body button')].find((b) => /^Serviced$/.test(b.innerText.trim())).click(); }); await wait(400);
    const h = await sheets();
    check('C3 "Hammer serviced" popup on top of Hammers', h[h.length - 1] === 'Hammer serviced', h);
    const probs = await popupProblems('Hammer serviced');
    check('C3b nothing overlapping in the popup', probs.length === 0, probs);
    await clickIn(/^Save$/); await wait(300);
    const err = await top();
    check('C3c empty → "Tick what was done, or type a note."', /Tick what was done/.test(err), err.slice(0, 300));
    await clickIn(/^Piston$/); await type('#tcCost', '4500');
    await clickIn(/^Save$/); await wait(600);
    const r = await app(() => ({ cash: (window.boreBillApp.loadFromStorage('borebill_cash', []) || []), toasts: (window.__toasts || []).slice(-2), card: document.getElementById('hammerServiceCard')?.hidden }));
    const exp = r.cash[0] || {};
    check('C3d ₹4,500 in Expenses · Service with "Hammer service · … · Piston"', exp.amount === 4500 && exp.category === 'service' && /Hammer service · 6\.5″ Mission.* · Piston/.test(exp.note || ''), exp);
    check('C3e Bills card gone (serviced today)', r.card === true, r.card);
    await app(() => { const it = [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => /Mission/.test(x.querySelector('.tt-row').innerText)); if (it.querySelector('.tt-item-body').hidden) it.querySelector('.tt-row').click(); }); await wait(300);
    const b = await rowBody(/Mission/);
    check('C3f hammer: "0 ft since the last service", Services list with Piston ₹4,500', /0 ft since the last service/.test(b) && /Piston/.test(b) && /₹4,500/.test(b), b.slice(0, 600));
});
await step('C4 Bits page: no "Sharpened" (owner 19 Dec 2026); Work details starts the bit from its last point', async () => {
    await closeAll();
    await openBits('Bits');
    const dbg = await app(() => { const it = [...document.querySelectorAll('.tt-sheet .tt-item')].find((x) => /KB-1023/.test(x.querySelector('.tt-row')?.innerText || '')); if (!it) return 'no item: ' + [...document.querySelectorAll('.tt-sheet h2')].map((h) => h.textContent).join('|'); const r = it.querySelector('.tt-row'); if (r.getAttribute('aria-expanded') !== 'true') r.click(); return r.getAttribute('aria-expanded'); }); await wait(300);
    const b = await rowBody(/KB-1023/);
    check('C4 bit KB-1023: no Sharpened button, Start to end: Point 2 · −2 mm · 161 mm', !/Sharpened/.test(b) && /Start to end/i.test(b) && /−2 mm/.test(b) && /161 mm/.test(b), { dbg, b: b.slice(0, 700) });
    await closeAll();
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    await app(() => window.boreBillApp.openBillDetailModal('f3')); await wait(400);
    await app(() => document.getElementById('bdmWorkRow').click()); await wait(500);
    // Work details on one page (v2.127.0): the hour meter; people, bit and hammer each a row with Change
    const go = (k) => app((k) => document.querySelector(`.tt-sheet .is-${k} .wk-chg`).click(), k).then(() => wait(250));
    const s1 = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().innerText);
    check('C4d "Hour meter now", it was 1,015 = last close', /Hour meter now/.test(s1) && /It was 1,015 before this bore/.test(s1), s1.slice(0, 300));
    await go('people');
    const t = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { on: [...s.querySelectorAll('.wk-op.is-on strong')].map((x) => x.textContent), ops: [...s.querySelectorAll('.wk-op strong')].map((x) => x.textContent) }; });
    check('C4e one operator; only operators to choose from, not the helper', t.on.length === 1 && t.ops.includes('Kumar') && t.ops.includes('Selvam') && !t.ops.includes('Ravi'), t);
    await app(() => document.querySelector('.tt-sheet .wk-op.is-on').click()); await wait(200);
    await go('bit');
    const mm = await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('input[aria-label="Bit size in mm"]')?.value);
    check('C4c bit page: bit KB-1023 starts at 160.5 mm (0.5 mm less than its last point, 161)', mm === '160.5', mm);
    await closeAll();
    await app(() => window.boreBillApp.closeBillDetailModal?.());
});
await step('C5 360 px: Bits & Hammers with services fits', async () => {
    await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    await p.waitForFunction(() => window.boreBillApp && window.boreBillApp.openStock, { timeout: 15000 }); await wait(500);
    await openBits();
    await openRow(/Mission/); await wait(300);
    const fit = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return s.scrollWidth <= s.clientWidth + 1; });
    check('C5 no sideways scroll at 360 px', fit);
    await p.screenshot({ path: `${OUT}/c5-360.png` });
    await closeAll();
});

await finish();
