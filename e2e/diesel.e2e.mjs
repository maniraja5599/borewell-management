// Diesel per vehicle (Dec 2026, owner 1-B / 2 litres too / 3-A / 4-A) in a phone-sized browser:
// low-diesel card on Bills, tank lines in Stock, Add purchase → Diesel (vehicle, over-tank warning,
// discount → only "You pay" in Expenses), card goes after the fill, tank settings (warn in litres),
// compressor per hour from the hour meter, Cash → Diesel is the same form, old entries "Not marked",
// Adjust: what is really in the tank (owner 2-A, with why and Undo since 29 Dec 2026).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/diesel.e2e.mjs                              (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('diesel');
const R1 = '00000000-0000-4000-8000-00000000dd01';
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const DAYS = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => [n, ago(n)]));

async function seed(role = 'owner', perms = {}) {
    await app((role, R1, perms) => {
        const rigs = [{ id: R1, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }];
        localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms,
            rigs, companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() }));
    }, role, R1, perms);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(800);
    await app((D, R1) => {
        const a = window.boreBillApp;
        const bill = (id, day, h0, h1) => ({ id, billNo: id, billDate: day, createdAt: `${day}T12:00:00Z`, custName: `Cust ${id}`, rigId: R1,
            snapshot: { docType: 'INVOICE', grandTotal: 90000, totalDepth: 500, pvc7Length: 0, pvc10Length: 0 }, payments: [],
            work: { v: 1, compStart: h0, compEnd: h1, bits: [] } });
        // 3 bores between the fills, 3 after the last one
        a.history = [bill('SM-1', D[9], 100, 105), bill('SM-2', D[8], 105, 110), bill('SM-3', D[7], 110, 115),
            bill('SM-4', D[4], 115, 120), bill('SM-5', D[3], 120, 125), bill('SM-6', D[2], 125, 130)];
        a.saveToStorage('borebill_history', a.history);
        a.saveToStorage('borebill_vehicles', [
            { id: 'v_rig', rigId: R1, type: 'rig', name: '', number: 'TN28AB1234', createdAt: `${D[11]}T08:00:00Z` },
            { id: 'v_sup', rigId: R1, type: 'support', name: '', number: 'TN28CD5678', createdAt: `${D[11]}T08:00:00Z`, tank: { size: 3000, warn: { by: 'pct', v: 20 }, feeds: 'compressor' } }
        ]);
        const fill = (id, day, litres, vehicleId) => ({ id, type: 'diesel', date: day, litres, rate: 94.5, amount: Math.round(litres * 94.5), source: 'bunk', bunk: 'IOC Mohanur', paidBy: 'cash', vehicleId, rigId: null, holderId: 'u1', createdAt: `${day}T06:00:00Z` });
        const old = { ...fill('c_old', D[11], 50, undefined) };
        delete old.vehicleId;
        a.saveToStorage('borebill_cash', [fill('c1', D[10], 300, 'v_rig'), fill('c2', D[6], 300, 'v_rig'), fill('c3', D[10], 2000, 'v_sup'), fill('c4', D[6], 1500, 'v_sup'), old]);
        window.__toasts = [];
        if (!a.__toastWrapped) { const o = a.showToast.bind(a); a.showToast = (m, ...r) => { window.__toasts.push(String(m)); return o(m, ...r); }; a.__toastWrapped = true; }
        window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
    }, DAYS, R1);
    await wait(400);
}
const top = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop() || document.querySelector('#tab-expenses.active'))?.innerText || '');
const clickIn = (re) => app((src) => { const r = new RegExp(src); const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, a, label')].find((x) => r.test(x.innerText.trim())); if (b) b.click(); return !!b; }, re.source);
const type = async (sel, v) => { await app((sel, v) => { const i = [...document.querySelectorAll(sel)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v); };
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
// Stock → Diesel card opens the Diesel page with the tanks (owner, 18 Dec 2026)
const openDiesel = async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /Diesel ·/.test(x.innerText)).click()); await wait(400);
};

await freshCompany();
await step('D1 rig lorry ran dry (100 L per bore × 3 bores) → "diesel low" card in Reminders', async () => {
    await seed();
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const c = await app(() => { const e = document.getElementById('dieselLowCard'); return { hidden: !e || e.hidden, txt: e?.innerText || '', inBox: !!e?.closest('#remindersBox') }; });
    check('D1 card "Rig 1 lorry diesel low: about 0 L … +1 more", inside the Reminders box', !c.hidden && /^\W*Rig 1 lorry diesel low: about 0 L/.test(c.txt) && /\+1 more/.test(c.txt) && c.inBox, c);
});
await step('D2 Stock: one line per tank — rig lorry Low, support lorry per hour from the hour meter', async () => {
    await openDiesel();
    const rows = await app(() => [...document.querySelectorAll('.df-trow')].map((r) => r.innerText.replace(/\s+/g, ' ')));
    check('D2a 2 tank lines', rows.length === 2, rows);
    check('D2b rig lorry: Low, "Tank 400 L · ~100 L per bore"', /Rig 1 lorry/.test(rows[0]) && /Low/.test(rows[0]) && /Tank 400 L · ~100 L per bore/.test(rows[0]), rows[0]);
    // 2,000 L for 15 hrs → 133.3 L per hr
    check('D2c support lorry: compressor "~133.3 L per hr", Tank 3,000 L', /Rig 1 support lorry/.test(rows[1]) && /~133\.3 L per hr/.test(rows[1]) && /Tank 3,000 L/.test(rows[1]), rows[1]);
    await p.screenshot({ path: `${OUT}/stock.png` });
});
await step('D3 tank sheet: per hour, last 3 months, Not marked note', async () => {
    await app(() => document.querySelectorAll('.df-trow')[1].click()); await wait(400);
    const t = await top();
    check('D3 "Uses about 133.3 L per hour of the compressor", table with Per hr, "1 older diesel entry has no vehicle"', /Uses about 133\.3 L per hour of the compressor/.test(t) && /PER HR/i.test(t) && /1 older diesel entry has no vehicle/.test(t), t.slice(0, 700));
    await p.screenshot({ path: `${OUT}/tank.png` });
    await closeAll();
});
await step('D4 Add purchase → Diesel: rig lorry, 500 L is more than the tank → warning, Save off', async () => {
    await app(() => window.boreBillApp.openPurchase({ tab: 'diesel' })); await wait(400);
    const chips = await app(() => [...document.querySelectorAll('.df-veh .sh-chip')].map((c) => c.innerText.trim()));
    check('D4a chips: Rig 1 Lorry / Rig 1 Support lorry / Other; rig lorry picked (last used)', chips.length === 3 && /^Rig 1\s+Lorry$/.test(chips[0]) && /^Rig 1\s+Support lorry$/.test(chips[1]) && chips[2] === 'Other', chips);
    await app(() => document.querySelectorAll('.df-veh .sh-chip')[0].click()); await wait(200);
    await type('[id^="dfLit"]', '500'); await type('[id^="dfRate"]', '94.50'); await wait(200);
    const w = await app(() => ({ warn: document.querySelector('.df-warn:not([hidden])')?.innerText || '', off: document.querySelector('.df-save').disabled }));
    check('D4b "More than the tank can take … room for 400 L. You typed 500 L.", Save off', /More than the tank can take/.test(w.warn) && /room for 400 L\. You typed 500 L\./.test(w.warn) && w.off, w);
    await clickIn(/^Make it 400 L$/); await wait(200);
    const f = await app(() => ({ lit: document.querySelector('[id^="dfLit"]').value, warn: !document.querySelector('.df-warn').hidden, off: document.querySelector('.df-save').disabled }));
    check('D4c Make it 400 L → litres 400, warning gone, Save on', f.lit === '400' && !f.warn && !f.off, f);
});
await step('D5 discount ₹1.50 per litre → You pay ₹37,200, only that goes to Expenses', async () => {
    await clickIn(/^Discount$/); await wait(200); await type('[id^="dfDisc"]', '1.50'); await wait(200);
    const t = await app(() => (document.querySelector('.df-total').innerText + ' ' + document.querySelector('.by-foot').innerText).replace(/\s+/g, ' '));
    check('D5a 400 L × ₹94.50 ₹37,800 · Discount − ₹600 · You pay ₹37,200 · ₹93.00 per litre', /₹37,800/.test(t) && /− ₹600/.test(t) && /400 L, cash ₹37,200/.test(t) && /Works out to ₹93\.00 per litre/.test(t), t);
    const probs = await popupProblems('Add purchase');
    check('D5b nothing overlapping in the diesel form', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/form.png` });
    await app(() => document.querySelector('.df-save').click()); await wait(500);
    const toast = await app(() => window.__toasts.pop() || '');
    check('D5c toast "400 L diesel saved · ₹37,200 in Expenses"', /400 L diesel saved · ₹37,200 in Expenses/.test(toast), toast);
});
await step('D6 after the fill the low card goes away; Stock shows about 400 L', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const card = await app(() => document.getElementById('dieselLowCard')?.innerText || '');
    await openDiesel();
    const row = await app(() => document.querySelector('.df-trow')?.innerText.replace(/\s+/g, ' ') || '');
    // the support lorry (compressor) is also empty in this seed: the card moves on to it
    check('D6 card no longer about the rig lorry (now the support lorry), rig lorry "about 400 L · 4 bores"', !/Rig 1 lorry/.test(card) && /Rig 1 support lorry diesel low/.test(card) && /about 400 L · 4 bores/.test(row), { card, row });
});
await step('D7 Expenses: diesel shows the discount, amount is the net; same form (vehicle chips + From a bunk)', async () => {
    await closeAll();
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /^\s*Expenses/.test(x.innerText)).click()); await wait(500);
    const t = await top();
    check('D7a Expenses list: "₹94.50/L − ₹1.50 off", −₹37,200', /₹94\.50\/L − ₹1\.50 off/.test(t) && /37,200/.test(t), t.slice(0, 900));
    await app(() => document.querySelector('.ex-add').click()); await wait(350);
    await app(() => document.querySelector('.is-exadd .ex-t[data-name="diesel"]').click()); await wait(500);
    await app(() => document.querySelector('.is-exadd .ex-dmore').click()); await wait(400);
    const f = await app(() => ({ src: !!document.querySelector('.tt-sheet .df') && /From a bunk/.test(document.querySelector('.df').innerText), veh: document.querySelectorAll('.df .df-veh .sh-chip').length }));
    check('D7b Add expense → Diesel → More is the same form: From a bunk / From a vehicle + vehicle chips', f.src && f.veh === 3, f);
    // From a vehicle: no rate, no discount, no paid by; saved with no cost (the rate of the last fill is not used)
    await clickIn(/^From a vehicle$/); await wait(300);
    const fv = await app(() => document.querySelector('.tt-sheet .df').innerText);
    check('D7c From a vehicle: no RATE / DISCOUNT / PAID BY, "No cost", vehicle chips under FROM WHICH VEHICLE', !/RATE FOR/i.test(fv) && !/DISCOUNT/i.test(fv) && !/PAID\?/i.test(fv) && /No cost/.test(fv) && /FROM WHICH VEHICLE/i.test(fv), fv.slice(0, 600));
    await type('[id^="dfLit"]', '20'); await wait(200);
    await app(() => document.querySelector('.tt-sheet .df-save').click()); await wait(600);
    const after = await top();
    check('D7d saved: "from a vehicle" in the list and no money for it', /from a vehicle/i.test(after) && !/1,890|1,860/.test(after), after.slice(0, 900));
    await closeAll();
});
await step('D8 Tank settings: warn in litres (must be less than the tank), saved', async () => {
    await openDiesel();
    await app(() => document.querySelectorAll('.df-trow')[0].click()); await wait(400);
    await clickIn(/^Tank settings$/); await wait(400);
    const box = await app(() => document.querySelector('.un-tank')?.innerText || '');
    const size = await app(() => document.querySelector('[id^="unTank"]')?.value);
    check('D8a vehicle page has "⛽ Diesel tank", size 400, 10% 20% 30% Litres', /Diesel tank/i.test(box) && /Litres/.test(box) && /20%/.test(box) && size === '400', { box, size });
    await app(() => { const l = [...document.querySelectorAll('.un-tank label.tt-chip')].find((x) => x.innerText.trim() === 'Litres'); l.querySelector('input').click(); }); await wait(200);
    await type('[id^="unTankL"]', '450');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-head-save').click()); await wait(300);
    const err = await top();
    check('D8b 450 L warn on a 400 L tank refused', /less than the tank/.test(err), err.slice(0, 200));
    await type('[id^="unTankL"]', '120');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.tt-head-save').click()); await wait(500);
    const t = await top();
    check('D8c tank sheet: "Low alert below 120 L"', /Low alert below 120 L/.test(t), t.slice(0, 600));
    await closeAll();
});
await step('D10 Adjust (owner 2-A): the real litres set the level', async () => {
    await openDiesel();
    await app(() => document.querySelectorAll('.df-trow')[0].click()); await wait(400);
    await clickIn(/^Adjust$/); await wait(300);
    await type('#adjTankReal', '500');
    await clickIn(/^Not sure$/).catch(() => {});
    await app(() => document.querySelector('.adj-save').click()); await wait(300);
    const bad = await top();
    check('D10a 500 L in a 400 L tank refused', /The tank holds 400 L/.test(bad), bad.slice(0, 200));
    await type('#adjTankReal', '150');
    await app(() => { [...document.querySelectorAll('.adj-why button')].find((b) => b.offsetParent && b.textContent === 'Leak or spill')?.click(); document.querySelector('.adj-save').click(); }); await wait(500);
    const said = await top();
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelector('.is-close').click()); await wait(400);
    const t = await top();
    check('D10b "Saved: … 150 L", then the tank page: about 150 L, to 150 L on', /Saved: .*150 L\./.test(said) && /about 150 L/.test(t) && /(Adjusted|Set) to 150 L on /.test(t), { said: said.slice(0, 400), t: t.slice(0, 400) });
    const probs = await popupProblems('Diesel');
    check('D10c nothing overlapping in the tank sheet', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/tanknow.png` });
    await closeAll();
});
await step('D9 manager sees the tanks too (4-A)', async () => {
    await seed('manager');
    await openDiesel();
    const n = await app(() => document.querySelectorAll('.df-trow').length);
    check('D9 manager: 2 tank lines in Stock → Diesel', n === 2, n);
    await closeAll();
});
await finish();
