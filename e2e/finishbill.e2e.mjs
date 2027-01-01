// "Finish Kumar's bill": popup on open for a customer without a bill (owner, 23 Dec 2026, v2.116.0).
//   npx vite preview --port 4173   ·   node e2e/finishbill.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('finishbill');
const shot = (n) => p.screenshot({ path: `${OUT}/fin-${n}.png` });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const tap = async (t) => { const ok = await app((t) => { const o = [...document.querySelectorAll('.tt-sheet')].at(-1); const b = [...o.querySelectorAll('button')].find((x) => x.innerText.trim() === t); b?.click(); return Boolean(b); }, t); await wait(500); return ok; };
const reload = async () => { await p.reload({ waitUntil: 'networkidle0' }); await wait(2800); };
const on = () => app(() => { localStorage.removeItem('drillrig_open_reminders_off'); localStorage.removeItem('drillrig_finish_bill_day'); localStorage.removeItem('drillrig_auto_popup_day'); });
const add = (c) => app((c) => { const a = window.boreBillApp; a.history = []; a.saveToStorage('borebill_history', []); a.customers = c; a.saveToStorage('borebill_customers', c); }, c);
const kumar = { id: 'c1', name: 'Kumar', phone: '+919876543210', village: 'Rasipuram', createdAt: '2026-12-20' };
const sheets = () => app(() => document.querySelectorAll('.tt-sheet').length);

await freshCompany();
await step('when it shows', async () => {
    await on(); await reload();
    check('P1 nobody added: no popup', (await sheets()) === 0, await top());
    await add([kumar]); await wait(3500);
    check('P2 not while they are adding one', (await sheets()) === 0, await top());
    await app(() => localStorage.setItem('drillrig_whats_new_seen', '2.100.0')); // news waits too
    await reload();
    const t = await top();
    check('P3 next open: name, place, two boxes', /Finish Kumar's bill/.test(t) && /Rasipuram\. Only the feet are left\./.test(t) && /Depth drilled/.test(t) && /7" casing/.test(t), t);
    check('P4 the button waits for the feet', await app(() => document.querySelector('.fin-go').disabled && document.querySelector('.fin-total').hidden));
    for (const w of [360, 411, 430]) { await p.setViewport({ width: w, height: 800, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(200); const x = await popupProblems(`w${w}`); check(`P5 ${w} px`, !x.length, x); await shot(`empty-${w}`); }
    await wait(4000); check('P6 nothing else opens over it', (await sheets()) === 1, await sheets());
    check('P7 Not now', await tap('Not now') && (await sheets()) === 0);
    await wait(4000); check('P8 and nothing after it on this open', (await sheets()) === 0, await top());
    await reload(); check('P9 once a day', !/Kumar's bill/.test(await top()), await top());
});
await step('cards after Not now', async () => {
    await app(() => { document.querySelectorAll('.tt-sheet .is-close').forEach((b) => b.click()); window.boreBillApp.switchTab('tab-home'); }); await wait(400);
    const h = await app(() => document.getElementById('tab-home').innerText.replace(/\s+/g, ' '));
    check('H1 Home: Finish the bill, or another customer', /Finish Kumar's bill/.test(h) && /New bill for another customer/.test(h) && !/null/.test(h), h);
    await shot('home');
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('H2 Bills card goes on with Kumar', /Kumar · Rasipuram/.test(await app(() => document.getElementById('firstBillCard').innerText.replace(/\s+/g, ' '))));
    await app(() => document.querySelector('#firstBillCard .fb-go').click()); await wait(400);
    check('H3 opens the same popup', /Finish Kumar's bill/.test(await top()), await top());
});
await step('feet to bill', async () => {
    await p.type('#finDepth', '500'); await p.type('#finCasing', '40'); await wait(300);
    check('F1 total with bata', /Bill total, with bata ₹67,000/.test(await top()), await top());
    await shot('typed');
    await tap('See the bill'); await wait(900);
    const r = await app(() => ({ see: document.getElementById('billReceiptPreviewWrapper')?.offsetParent !== null, cust: document.getElementById('receiptCustomerBox')?.textContent.replace(/\s+/g, ' '), total: document.getElementById('rcptGrandTotal')?.textContent, site: document.getElementById('custLocation').value }));
    check('F2 the normal preview: Kumar, Rasipuram, ₹67,000', r.see && /Kumar/.test(r.cust) && r.site === 'Rasipuram' && /67,000/.test(r.total), r);
    await shot('bill');
    await app(() => window.boreBillApp.saveCurrentBillToHistory()); await wait(900);
    check('F3 saved once', await app(() => window.boreBillApp.history.length === 1 && window.boreBillApp.history[0].snapshot.totalDepth === 500));
    await on(); await reload();
    check('F4 a bill exists: never again', !/Finish/.test(await top()) && await app(() => window.boreBillApp.waitingBill() === null), await top());
});
await step('no village, long name, 4.75", viewer', async () => {
    await freshCompany(); await add([{ id: 'c2', name: 'Sri Lakshmi Narayana Farms', phone: '', village: '', createdAt: 'x' }]);
    await on(); await reload();
    check('E1 asks the village as well', /Finish the bill/.test(await top()) && /Sri Lakshmi Narayana Farms\. Only the village and the feet are left/.test(await top()), await top());
    await p.type('#finDepth', '450'); check('E2 still waits for the village', await app(() => document.querySelector('.fin-go').disabled));
    await p.type('#finSite', 'Salem'); await shot('village');
    await tap('See the bill'); await wait(800);
    check('E3 the village is on the bill', (await app(() => document.getElementById('custLocation').value)) === 'Salem' && await app(() => document.getElementById('billReceiptPreviewWrapper')?.offsetParent !== null));
    await freshCompany(); await add([kumar]);
    await app(() => { const a = window.boreBillApp; a.switchTab('tab-bill'); a.selectCustomerIntoBill(a.customers[0]); a.setBoreSize('4.75"'); a.openFinishBill(); }); await wait(400);
    check('E4 a 4.75" bore asks 5" casing', /5" casing/.test(await top()), await top());
    await p.type('#finDepth', '300'); await p.type('#finCasing', '40'); await wait(300);
    check('E5 40,000 + 12,000 + bata 1,000', /₹53,000/.test(await top()), await top());
    await app(() => localStorage.setItem('drillrig_access_v1', JSON.stringify({ role: 'viewer', userId: 'u2', name: 'V', rigs: [{ id: 'r1', name: 'Rig 1', bill_prefix: 'R1', is_default: true, active: true, archived: false, trial_ends_at: '2027-03-31T18:00:00Z' }] })));
    await on(); await reload();
    check('E6 view only: never asked', !/Finish/.test(await top()), await top());
});
await finish();
