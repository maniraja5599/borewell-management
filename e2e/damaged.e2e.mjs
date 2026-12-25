// The app opens whatever is damaged on the phone (audit, 23 Dec 2026): one bill whose "made at" was a number,
// or a role without its list of rigs, kept the whole app shut. (tests/repairList.test.js: the same, piece by piece.)
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/damaged.e2e.mjs                             (in another)
import { startHarness, wait } from './harness.mjs';
import { RIGS, accessOf, lists, seed, dayBefore } from './tenrigs-data.mjs';

const { p, check, app, step, freshCompany, finish } = await startHarness('damaged', { android: true });
const said = []; p.on('console', (m) => { if (m.type() === 'error' && /start step|Boot Error/.test(m.text())) said.push(m.text().slice(0, 200)); });
const T = dayBefore(0);
const data = lists(); const b0 = data.bills[0];
data.bills = [{ ...b0, id: 'x1', createdAt: 1766467200000 }, { ...b0, id: 'x2', createdAt: -5, updatedAt: {} }, { ...b0, id: 'x3', billDate: 20261223 }, { ...b0, id: 'x4', snapshot: null, payments: 'x' },
    { ...b0, id: 'x5', custName: null, custPhone: 9842712345, custLocation: {} }, { ...b0, id: 'x6', billDate: null, createdAt: null }, { id: 'x7' }, { ...b0, id: 'x8', rigId: 'gone' }, ...data.bills.slice(0, 20)];
for (const k of ['workers', 'cash', 'attendance', 'vehicles', 'tools', 'stock']) data[k] = [...data[k].slice(0, 8), { id: `bare-${k}` }, { ...data[k][0], id: `odd-${k}`, createdAt: 5, date: null, name: 7, amount: 'abc' }];
await freshCompany();
await seed(p, app, data, accessOf('owner', RIGS.slice(0, 3)), wait);
/** The last start step is done, every page draws, and a bill still adds up. */
const works = async () => {
    let ok = false; for (let i = 0; i < 60 && !ok; i++) { ok = await app(() => typeof window.boreBillApp?.openHelp === 'function').catch(() => false); if (!ok) await wait(50); }
    const pages = await app(() => { const bad = []; for (const t of ['tab-home', 'tab-bill', 'tab-history', 'tab-customers', 'tab-expenses', 'tab-rates', 'tab-brand']) try { window.boreBillApp.switchTab(t, false, false); } catch (e) { bad.push(`${t}: ${e.message}`); } return bad; }).catch((e) => [e.message]);
    const total = await app(() => { const put = (v) => { const i = document.getElementById('totalDepth'); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); return window.boreBillApp.lastResult?.grandTotal; }; const t = put('300'); put(''); return t; }).catch((e) => e.message);
    const words = await app(() => /\bundefined\b|\bNaN\b|\[object /.exec(document.body.innerText)?.[0] || '').catch(() => '');
    return { ok: ok && !pages.length && total > 20000 && !words && !said.length, pages, total, words, said: said.splice(0) };
};
await step('odd rows in every list', async () => { said.length = 0; await p.reload({ waitUntil: 'networkidle0' }); const w = await works(); check('D1 odd rows in bills, staff, money, stock: the app opens and works', w.ok, w); });
await step('each setting damaged', async () => {
    const base = await app(() => Object.fromEntries(Object.entries(localStorage)));
    const j = (k) => JSON.parse(base[k] || '{}');
    const brand = j('borebill_brand'); const acc = j('drillrig_access_v1'); const cards = j('borebill_rate_profiles'); const last = j('borebill_last_session'); const rates = j('borebill_rates');
    const list = [
        ['the role has no list of rigs', 'drillrig_access_v1', { ...acc, rigs: 'x' }], ['the role is empty', 'drillrig_access_v1', {}], ['the role lists are null', 'drillrig_access_v1', { ...acc, rigs: [null, ...acc.rigs], companies: null, invites: null, perms: null }],
        ['the phone number is a number', 'borebill_brand', { ...brand, phones: 9842712345, companyName: 7, gstNumber: 5, upiId: 5 }], ['the pipe names are gone', 'borebill_brand', { ...brand, casing1Name: 7, casing2Name: null, finalBillTermsNote: 5 }], ['the company profile is a list', 'borebill_brand', []],
        ['rate cards without rates', 'borebill_rate_profiles', [null, { id: 'x', name: 'Bad' }]], ['one good card between bad ones', 'borebill_rate_profiles', Array.isArray(cards) ? [null, ...cards, 5] : [5]],
        ['rates without slabs', 'borebill_rates', { ...rates, slabRates: 'x', baseDrillingRate: null }], ['the bill being typed', 'borebill_last_session', { ...last, custName: 7, custPhone: 98, totalDepth: 'x', extraItems: 'x', currentWizardStep: null }], ['saved items', 'borebill_saved_extras', [null, 5, 'x', {}]]
    ];
    for (const [name, key, value] of list) {
        await app((base, k, v) => { localStorage.clear(); for (const [a, b] of Object.entries(base)) localStorage.setItem(a, b); localStorage.setItem(k, v); }, base, key, JSON.stringify(value));
        said.length = 0; await p.reload({ waitUntil: 'load' }); const w = await works();
        check(`D2 ${name}: the app opens and works`, w.ok, w);
    }
    check('D3 the bills are still there', await app((T) => window.boreBillApp.history.length >= 25 && window.boreBillApp.history.some((b) => b.billDate === T), T));
});
await finish();
