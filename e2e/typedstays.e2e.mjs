// What was typed is never lost by a tap on something else (owner, 29 Dec 2026): Add purchase tabs, other items, Casing
// pipes (the first count, when another phone changes something), Attendance (Weekly / Monthly), and the tank litres after diesel is saved.
import { startHarness, wait } from './harness.mjs';

const { p, check, app, step, freshCompany, finish } = await startHarness('typedstays');
const R1 = '00000000-0000-4000-8000-00000000dd01';
await freshCompany();
await app((R1) => { localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs: [{ id: R1, name: 'Rig 1', active: true, is_default: true }], companies: [], invites: [], currentRigId: R1, updatedAt: Date.now() })); }, R1);
await p.reload({ waitUntil: 'networkidle0' }); await wait(700);
await app((R1) => {
    const a = window.boreBillApp; const c = '2026-12-01T08:00:00Z';
    a.saveToStorage('borebill_vehicles', [{ id: 'v2', rigId: R1, type: 'compressor', name: 'ELGi PG 1100 Trailer Compressor', createdAt: c, tank: { size: 300, warn: { by: 'pct', v: 20 } } }]);
    a.saveToStorage('borebill_cash', [{ id: 'c2', type: 'diesel', litres: 120, rate: 92.5, amount: 11100, source: 'bunk', bunk: 'IOC', paidBy: 'cash', date: '2026-12-02', vehicleId: 'v2', holderId: 'u1', rigId: R1, createdAt: c }]);
    a.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Kumar', code: 'OP-001', type: 'operator', status: 'active', rigId: R1, wages: [{ from: '2026-01-01', perDay: 900 }] }]);
    a.saveToStorage('borebill_stock', [{ id: 'st1', type: 'opening', date: '2026-09-01', casing1Ft: 400, casing2Ft: 60, casing1Pipes: 20, casing2Pipes: 3, pipeFt: 20, rigId: R1, createdAt: c }]);
}, R1);
const put = (id, v) => app((id, v) => { const i = [...document.querySelectorAll(id)].pop(); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, id, v);
const val = (...ids) => app((ids) => ids.map((id) => [...document.querySelectorAll(id)].pop()?.value ?? '-').join('|'), ids);
const tab = async (k) => { await app(() => document.querySelector('.by-other').click()); await wait(200); await app((k) => document.querySelector(`[data-buy=${k}]`).click(), k); await wait(200); };
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await step('S1 Add purchase: pipes, bit, hammer, diesel and back', async () => {
    await app(() => window.boreBillApp.openPurchase({ tab: 'pipes' })); await wait(300);
    await put('#shCount', '40'); await put('#shCost', '1900'); await put('#shBill', 'B-7');
    await tab('bit'); await put('#bbCode', 'KB-9'); await put('#bbPrice', '9200');
    await tab('hammer'); await put('#bbBrand', 'Numa'); await put('#bbPrice', '48000');
    await tab('diesel'); await put('[id^=dfLit]', '50'); await put('[id^=dfNote]', 'Night');
    await tab('pipes');
    const a = await val('#shCount', '#shCost', '#shBill');
    await app(() => document.querySelectorAll('[data-pk=shSize] button')[1].click()); await wait(120);
    const a2 = await val('#shCount', '#shCost');
    await tab('diesel'); const d = await val('[id^=dfLit]', '[id^=dfNote]', '[id^=dfRate]');
    await tab('bit'); const b = await val('#bbCode', '#bbPrice');
    await tab('hammer'); const h = await val('#bbBrand', '#bbPrice');
    check('S1 every tab still has its own numbers; another pipe size keeps the count and the typed cost', a === '40|1900|B-7' && a2 === '40|1900' && d === '50|Night|92.5' && b === 'KB-9|9200' && h === 'Numa|48000', { a, a2, d, b, h });
    await closeAll();
});
await step('S2 Casing pipes: Adjust keeps what is typed when the page behind it is drawn again', async () => {
    await app(() => window.boreBillApp.openStock({})); await wait(300);
    await app(() => [...document.querySelectorAll('.sh-card')].find((x) => /Casing/.test(x.innerText)).click()); await wait(300);
    const act = async (t) => { await app((t) => [...document.querySelectorAll('.ps-act')].find((b) => b.textContent.includes(t)).click(), t); await wait(120); };
    await act('Adjust'); await put('#adjPipeReal', '17'); await app(() => document.querySelector('.adj-pm').lastElementChild.click());
    await app(() => { [...document.querySelectorAll('.adj-why button')].find((b) => b.textContent === 'Lost').click(); window.dispatchEvent(new CustomEvent('drillrig:stock-changed')); }); await wait(150);
    const a = await val('#adjPipeReal'); const b = await app(() => document.querySelector('.adj-why [aria-pressed="true"]:not([data-size])')?.textContent);
    await app(() => document.querySelector('.adj-save').click()); await wait(250);
    const c = await val('#adjPipeReal');
    check('S2 18 (17 and one more) and Lost are kept; after Save the box shows the new count', a === '18' && b === 'Lost' && c === '18', { a, b, c });
    await closeAll();
});
await step('S3 Attendance & wages: the advance stays when Weekly / Monthly is tapped', async () => {
    await app(() => window.boreBillApp.openAttendance?.({ tab: 'wages' })); await wait(300);
    if (!await app(() => !!document.querySelector('input[name=atTab]'))) {
        await app(() => { window.boreBillApp.switchTab('tab-brand', false, false); [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => /^\s*Staff/.test(x.innerText)).click(); }); await wait(350);
        await app(() => [...document.querySelectorAll('.tt-sheet button')].find((x) => /Mark today/.test(x.textContent)).click()); await wait(300);
    }
    await app(() => document.querySelector('input[name=atTab][value=wages]').click()); await wait(150);
    await app(() => document.querySelector('.tt-item[data-wid=w1] .tt-row').click()); await wait(150);
    await app(() => [...document.querySelectorAll('.tt-item[data-wid=w1] button')].find((b) => /Give advance/.test(b.textContent)).click()); await wait(150);
    await put('[id^=atAmt]', '750');
    await app(() => { const r = [...document.querySelectorAll('[name^=atCycle]')].find((x) => !x.checked); r.click(); }); await wait(150);
    check('S3 ₹750 is still there', await val('[id^=atAmt]') === '750', await val('[id^=atAmt]'));
    await closeAll();
});
await step('S4 diesel saved: the line says how many litres are in the tank now', async () => {
    await app(() => window.boreBillApp.openExpenses()); await wait(300);
    await app(() => document.querySelector('.ex-add').click()); await wait(300);
    const key = (k) => app((k) => [...document.querySelectorAll('.ap-key')].find((b) => b.textContent === k).click(), k);
    for (const k of ['3', '0', '00']) await key(k);
    await app(() => document.querySelector('.ex-t[data-name=diesel]').click()); await wait(500);
    await key('3'); await key('2'); await wait(1000);
    const t = await app(() => document.querySelector('.ex-tip').textContent); const veh = await app(() => document.querySelector('.ex-veh').innerText.replace(/\s+/g, ' ').trim());
    await app(() => document.querySelector('.ex-done').click()); await wait(250);
    const l = await app(() => document.querySelector('.ex-line-top').innerText.replace(/\s+/g, ' '));
    check('S4 about 120 L now, 152 of 300 after this; saved: Tank about 152 L now; the compressor has a short name', /about 120 L now, 152 L of 300 L after this/.test(t) && /32 L ₹3,000 saved\. Tank about 152 L now/.test(l) && veh === 'Rig 1 Compressor', { t, l, veh });
});
await finish();
