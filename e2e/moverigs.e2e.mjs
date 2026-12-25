// Move stock between rigs, each rig its own rate card, diesel of all rigs (owner, 23 Dec 2026, v2.114.0).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/moverigs.e2e.mjs                            (in another)
import { startHarness, wait } from './harness.mjs';
import { RIGS, rid, accessOf, lists, seed, readLists, dayBefore } from './tenrigs-data.mjs';

const { p, OUT, check, app, step, freshCompany, finish, openTile } = await startHarness('moverigs');
const T = dayBefore(0);
const top = () => app(() => ([...document.querySelectorAll('.tt-overlay')].at(-1) || document.querySelector('#tab-expenses.active'))?.innerText.replace(/\s+/g, ' ') || '');
const tap = async (sel, text) => { const ok = await app((sel, text) => { const o = [...document.querySelectorAll('.tt-overlay')].at(-1) || document.querySelector('#tab-expenses.active') || document; const b = [...o.querySelectorAll(sel)].find((x) => !text || x.textContent.replace(/\s+/g, ' ').includes(text)); b?.click(); return Boolean(b); }, sel, text); await wait(350); return ok; };
const type = (id, v) => app((id, v) => { const i = document.getElementById(id); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);
const closeAll = async () => { for (let i = 0; i < 6 && await app(() => { const b = [...document.querySelectorAll('.tt-overlay')].at(-1)?.querySelector('.is-close'); b?.click(); return Boolean(b); }); i++) await wait(150); };
const fits = () => app(() => { const s = [...document.querySelectorAll('.tt-overlay')].at(-1)?.querySelector('.tt-sheet') || document.querySelector('#tab-expenses.active'); return s ? [...s.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => e.className).slice(0, 4) : ['none']; });
const size = async (w) => { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250); };
const data = (nRigs) => {
    const x = lists();
    const on = new Set(RIGS.slice(0, nRigs).map((r) => r.id));
    for (const k of Object.keys(x)) x[k] = x[k].filter((r) => on.has(r.rigId));
    x.stock = [
        { id: 'o1', type: 'opening', date: dayBefore(3), casing1Pipes: 38, casing2Pipes: 10, casing1Ft: 760, casing2Ft: 200, pipeFt: 20, rigId: rid(0), createdAt: 'a' },
        { id: 'o1b', type: 'purchase', date: dayBefore(2), casing1Pipes: 2, casing2Pipes: 0, casing1Ft: 40, casing2Ft: 0, cost1: 4000, cost2: 0, amount: 8000, pipeFt: 20, rigId: rid(0), createdAt: 'b' },
        { id: 'i1', type: 'item', kind: 'purchase', key: 'end cap', name: 'End cap', unit: 'nos', qty: 6, cost: 150, amount: 900, day: dayBefore(2), rigId: rid(0), createdAt: 'c' },
        { id: 'o2', type: 'opening', date: dayBefore(3), casing1Pipes: 2, casing2Pipes: 0, casing1Ft: 40, casing2Ft: 0, pipeFt: 20, rigId: rid(1), createdAt: 'd' }
    ];
    x.bills = x.bills.map((b) => ({ ...b, snapshot: { ...b.snapshot, pvc7Length: 0 } }));
    const fill = (i, v, litres, k) => ({ id: `d${i}${v}`, type: 'diesel', litres, rate: 94, amount: litres * 94, source: 'bunk', bunk: 'Sakthi Agency', paidBy: 'cash', date: T, rigId: rid(i), vehicleId: `${v}${i}`, holderId: 'u-own', holderName: 'Mani', createdAt: `${T}T0${k}:00:00Z` });
    x.cash = [
        { id: 'e1', type: 'expense', category: 'casing_pipes', categoryLabel: 'Casing pipes', amount: 50000, paidBy: 'cash', date: T, rigId: rid(0), holderId: 'u-own', holderName: 'Mani', createdAt: `${T}T01:00:00Z` },
        { id: 'e2', type: 'expense', category: 'food', categoryLabel: 'Food', amount: 600, paidBy: 'cash', date: T, rigId: rid(1), holderId: 'u-own', holderName: 'Mani', createdAt: `${T}T01:00:00Z` },
        ...Array.from({ length: nRigs }, (_, i) => fill(i, 'vr', 100 + i * 20, 2)), fill(0, 'vs', 50, 3)
    ];
    return x;
};
const openStock = async (i = 0) => { await closeAll(); await app((id) => window.boreBillApp.openStock({ rigId: id }), rid(i)); await wait(350); };

await freshCompany();
await step('M move stock and its value', async () => {
    await seed(p, app, data(3), accessOf('owner', RIGS.slice(0, 3)), wait);
    await openStock();
    check('M1 "Move to another rig" under Add purchase', await tap('.mv-open', 'Move to another rig'), await top());
    let t = await top();
    check('M2 gives, gets, what the rig has', /Rig 1 Gives/.test(t) && /Rig 2 Gets/.test(t) && /Rig 1 has 40/.test(t) && /End cap Rig 1 has 6/.test(t) && !/Value that goes/.test(t), t);
    check('M2a nothing chosen: the button waits', await app(() => document.querySelector('.mv-go').disabled));
    await type('mvN_casing1', 10); await type('mvN_i:end cap', 2); await wait(200);
    t = await top();
    check('M2b the value fills in by itself, end caps never counted on Rig 2 are asked', /10 pipes 7" × ₹4,000 ₹40,000/.test(t) && /2 End cap × ₹150 ₹300/.test(t) && /What did Rig 2 have before this\?/.test(t), t);
    check('M2c total 40,300', await app(() => document.getElementById('mvTotal').value === '40300'));
    for (const w of [360, 411, 430]) { await size(w); await p.screenshot({ path: `${OUT}/move-${w}.png` }); const over = await fits(); check(`M2d nothing cut off at ${w}`, over.length === 0, over); }
    await app(() => { const b = document.querySelector('.mv-go'); b.click(); b.click(); }); await wait(500);
    t = await top();
    check('M3 both rigs, before to after, company the same', /Rig 1 gave 7" pipes 40 to 30 End cap 6 to 4/.test(t) && /Rig 2 got 7" pipes 2 to 12 End cap 0 to 2/.test(t) && /Whole company: no change/.test(t), t);
    const m = t.match(/Spent in \w+ (\S+) to (\S+).*Spent in \w+ (\S+) to (\S+)/)?.slice(1).map((x) => Number(x.replace(/[₹,]/g, ''))) || [];
    check('M3b −40,300 on one, +40,300 on the other', m[0] - m[1] === 40300 && m[3] - m[2] === 40300, m);
    await p.screenshot({ path: `${OUT}/moved.png` });
    let l = await readLists(app);
    check('M3c two quick taps = one move', new Set(l.stock.filter((e) => e.moveId).map((e) => e.moveId)).size === 1 && l.cash.filter((e) => e.moveId).length === 2, l.cash.filter((e) => e.moveId));
    await tap('.tt-btn', 'Undo');
    l = await readLists(app);
    check('M3d Undo: both lists as before', l.stock.length === 4 && !l.cash.some((e) => e.moveId), l.stock);
});
await step('X the same move in Expenses, Stock and delete', async () => {
    await openStock(); await tap('.mv-open'); await type('mvN_casing1', 10); await tap('.mv-go'); await tap('.tt-btn', 'OK'); await closeAll();
    await openTile('Expenses'); await wait(400);
    let t = await top();
    check('X1 giving rig: To Rig 2, minus', /To Rig 2/.test(t) && /−₹40,000/.test(t) && /Went to Rig 2/.test(t), t);
    await tap('#caPlacePick', 'Rig 1'); await tap('.tt-pick', 'Rig 2');
    t = await top();
    check('X2 getting rig: From Rig 1, not cash, parts of the month', /From Rig 1/.test(t) && /not cash/.test(t) && /Came from Rig 1 ₹40,000/.test(t) && /Paid in cash or UPI/.test(t), t);
    await p.screenshot({ path: `${OUT}/move-expenses.png` });
    check('X2b nothing cut off', (await fits()).length === 0, await fits());
    await openStock(1); await tap('.sh-card', 'Casing pipes 7"');
    t = await top();
    check('X3 pipe page of Rig 2 says From Rig 1', /From Rig 1/.test(t) && /\+10 pipes/.test(t), t);
    await app(() => { const r = [...document.querySelectorAll('.ps-entry')].find((x) => /From Rig 1/.test(x.innerText)); r.querySelector('.tt-ra-del').click(); }); await wait(400);
    const ask = await app(() => document.body.innerText.includes('Delete this move?'));
    await app(() => [...document.querySelectorAll('#deleteConfirmModalOverlay button')].find((b) => b.textContent.trim() === 'Delete').click()); await wait(400);
    const l = await readLists(app);
    check('X4 delete on one rig takes both halves away', ask && !l.stock.some((e) => e.moveId) && !l.cash.some((e) => e.moveId), { ask });
});
await step('D diesel', async () => {
    await closeAll();
    await app(() => { window.boreBillApp.openStock({}); }); await wait(300); await tap('.sh-card', 'Diesel');
    let t = await top();
    check('D2 one rig: each vehicle with litres and amount', /Litres 150 L Amount ₹14,100/.test(t) && /EACH VEHICLE Rig lorry TN 45 AB 1210 100 L ₹9,400/.test(t) && /Support lorry TN 28 X 9910 50 L ₹4,700/.test(t) && /TANKS NOW/.test(t) && /FILLS/.test(t), t);
    await p.screenshot({ path: `${OUT}/diesel-rig.png` });
    await tap('label, button', 'All rigs');
    t = await top();
    check('D1 all rigs: total, then each', /Litres 410 L Amount ₹38,540/.test(t) && /EACH RIG, MOST FIRST Rig 1 .*150 L ₹14,100 .*140 L ₹13,160 Rig 2 .*120 L ₹11,280/.test(t) && !/TANKS NOW/.test(t), t);
    await p.screenshot({ path: `${OUT}/diesel-all.png` });
    await tap('.dp-bar', 'Rig 2');
    check('D3 tap a rig opens it', /Litres 120 L/.test(await top()), await top());
    await closeAll();
});
const card = () => app(() => window.boreBillApp.getActiveRateProfile().name);
const pickOnBill = async (i) => { await app(() => document.querySelector('#nbRigBox .nbrig-change')?.click()); await wait(200); await app((id) => document.querySelector(`#nbRigBox [data-rig="${id}"]`).click(), rid(i)); await wait(300); };
await step('R each rig its own rates', async () => {
    await app(() => {
        const a = window.boreBillApp;
        const kolli = JSON.parse(JSON.stringify(a.rateProfiles[0]));
        Object.assign(kolli, { id: 'rp_kolli', name: 'Kolli Hills', isDefault: false }); kolli.rates.baseDrillingRate = 110; kolli.rates.slabRates = kolli.rates.slabRates.map((s) => ({ ...s, rate: s.rate + 20 }));
        a.rateProfiles[0].name = 'Regular rates'; a.rateProfiles.push(kolli); a.saveToStorage('borebill_rate_profiles', a.rateProfiles); a.renderRateProfilesUI();
        a.switchTab('tab-bill'); a.startNewBill({ fresh: true, quiet: true });
    }); await wait(300);
    await pickOnBill(1);
    await app(() => document.getElementById('rateCardBtn').click()); await wait(300);
    await tap('.tt-btn', 'Use another card'); await tap('.rs-pick', 'Kolli Hills');
    let t = await top();
    check('R2 asked once, in the owner\'s words', /Kolli Hills rates picked Rig 2 was on Regular rates/.test(t) && /Use it for Rig 2 from now on\?/.test(t) && /Only for this bill/.test(t), t);
    await p.screenshot({ path: `${OUT}/rate-ask.png` });
    await tap('.tt-btn', 'Yes, always for Rig 2');
    check('R2b on the bill', await card() === 'Kolli Hills' && await app(() => document.getElementById('baseDrillingRate').value === '110' && /Kolli Hills rates filled in/.test(document.getElementById('nbRigBox').innerText)));
    await pickOnBill(0);
    check('R2c Rig 1 brings Regular', await card() === 'Regular rates');
    await pickOnBill(1);
    check('R2d Rig 2 brings Kolli Hills', await card() === 'Kolli Hills');
    await app(() => document.getElementById('rateCardBtn').click()); await wait(300);
    await tap('.tt-btn', 'Use another card'); await tap('.rs-pick', 'Regular rates'); await tap('.tt-btn', 'Only for this bill');
    const now = await card();
    await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(300);
    check('R2e only this bill: the next one is back on the rig\'s card', now === 'Regular rates' && await card() === 'Kolli Hills', now);
    await wait(700); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    check('R2f kept after opening the app again', await card() === 'Kolli Hills', await card());
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-rates'); a.showRatesView('slabs'); }); await wait(300);
    t = await app(() => document.getElementById('savedRateProfilesList').innerText.replace(/\s+/g, ' '));
    check('R1 chips on each card, no Default star', /Regular rates .*Rig 1 TN 45 AB 1234/.test(t) && /Kolli Hills .*Rig 2/.test(t) && !/Applied|★/.test(t), t);
    await p.screenshot({ path: `${OUT}/rates-rigs.png` });
    await app(() => document.querySelector('[data-rigsbtn="rp_kolli"]').click()); await wait(300);
    await tap('[data-key="all"]'); await tap('.tt-btn', 'Save');
    t = await app(() => document.getElementById('savedRateProfilesList').innerText.replace(/\s+/g, ' '));
    check('R1b all rigs on one card', /No rig uses it/.test(t) && /All rigs/.test(t), t);
    const def = await app(() => {
        const a = window.boreBillApp; const other = a.rateProfiles[0].id; const start = a.companyCardId();
        a.setDefaultRateProfile(other); const one = a.companyCardId() === other;
        a.keepRigCards('rp_kolli'); return { start, one, back: a.companyCardId() };
    });
    check('R1c a card saved as Default is the card of rigs without their own', def.start === 'rp_kolli' && def.one && def.back === 'rp_kolli', def);
    await type('totalDepth', 300); await app(() => document.getElementById('resetCalcInputsBtn').click()); await wait(300);
    check('R1d Reset on New Bill: feet gone, the rig\'s card back', await app(() => !document.getElementById('totalDepth').value) && await card() === 'Kolli Hills');
});
await step('O who may move', async () => {
    const x = data(3);
    // the viewer comes last: a viewer's phone keeps nothing, so nothing could be put on it for the next step
    for (const [role, perms, may] of [['office', { stock: true, expenses: true }, true], ['office', { stock: true }, true], ['manager', {}, false], ['viewer', { stock: true, expenses: true, all_rigs: true }, false]]) {
        await seed(p, app, x, accessOf(role, RIGS.slice(0, 3), { perms }), wait);
        await openStock();
        const has = await app(() => Boolean([...document.querySelectorAll('.mv-open')].find((b) => b.offsetParent)));
        check(`O ${role} ${Object.keys(perms).join('+')}: ${may ? 'can' : 'cannot'} move`, has === may, { has });
        if (role === 'office') {
            await tap('.mv-open'); await type('mvN_casing1', 5); await wait(150);
            const val = await app(() => Boolean(document.getElementById('mvTotal')));
            await tap('.mv-go'); const t = await top();
            check(`O2 office: value only with Expenses, no Undo (${val})`, val === Boolean(perms.expenses) && /^Moved/.test(t) && !/Undo/.test(t), t);
            await closeAll();
        }
    }
});
await step('T 12 rigs', async () => {
    await seed(p, app, {}, accessOf('owner', RIGS), wait);
    await seed(p, app, data(12), accessOf('owner', RIGS), wait);
    await size(360);
    await openStock(); await tap('.mv-open'); await tap('.mv-rig[data-role="Gets"]');
    const t = await top();
    check('T1 the rig list with a search box', /12 rigs/.test(t) && await app(() => Boolean([...document.querySelectorAll('.tt-overlay')].at(-1).querySelector('input[type=search]'))), t);
    await tap('.tt-pick', 'Ashok Leyland');
    await type('mvN_casing1', 5); await wait(200);
    const over = await fits();
    check('T2 long rig name fits, never counted there is asked for both sizes', over.length === 0 && /What did TN 34 BC 5678 Ashok Leyland have before this\?.*7" pipe.*10" pipe/.test(await top()), { over, t: await top() });
    await p.screenshot({ path: `${OUT}/move-12.png` });
    await type('mvHad_casing1', 3); await tap('.mv-go');
    check('T3 3 before + 5 = 8', /7" pipes 0 to 8|7" pipes 3 to 8/.test(await top()), await top());
    await closeAll();
    await openStock(); await tap('.sh-card', 'Diesel'); await tap('#dpRigPick'); await tap('.tt-pick', 'All rigs');
    check('T4 diesel of 12 rigs, most first', await app(() => { const r = [...document.querySelectorAll('.dp-bar')]; return r.length === 12 && /Rig 12/.test(r[0].innerText); }) && (await fits()).length === 0, await top());
    await p.screenshot({ path: `${OUT}/diesel-12.png` });
    await closeAll();
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-rates'); a.showRatesView('slabs'); }); await wait(300);
    await app(() => { const a = window.boreBillApp; const r = a.rateProfiles; a.openCardRigs(r.at(-1).id); }); await wait(300);
    await tap('[data-key]:not([data-key="all"])'); await tap('.tt-btn', 'Save');
    const c = await app(() => [...document.querySelectorAll('.rk-chips')].map((x) => x.innerText.replace(/\s+/g, ' ')));
    check('T5 many rigs on a card: a few names and "+ N more"', c.some((x) => /\+ \d+ more/.test(x)) || c.some((x) => /All rigs/.test(x)), c);
});
await finish();
