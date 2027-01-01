// Menu > Delete my account (1 Jan 2027, SQL 0097) and the App lock line of the iPhone app; the server and the iPhone are faked.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems } = await startHarness('deleteaccount');
const RIG = '00000000-0000-4000-8000-00000000dd01';
const calls = [];
rpcStub('drillrig_account_state', () => { calls.push('state'); return { due: null, businesses: [{ name: 'Sri Murugan Borewells', bills: 1234, people: 5 }] }; });
rpcStub('drillrig_account_delete', () => { calls.push('delete'); return { due: new Date(Date.now() + 30 * 864e5).toISOString() }; });
rpcStub('drillrig_account_receipt', (a) => { calls.push(`word ${String(a?.p_receipt || '').length}`); return true; });
rpcStub('drillrig_account_gone', () => { calls.push('gone'); return true; });
await freshCompany();
const enter = () => app((RIG) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Raju', email: 'raju.borewells@gmail.com', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, rigs: [{ id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false }], companies: [], invites: [], currentRigId: RIG, updatedAt: Date.now() })), RIG);
const menu = async () => { await p.reload({ waitUntil: 'networkidle0' }); await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(1200); };
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].at(-1)?.innerText.replace(/\s+/g, ' ') || '');
const tap = (s) => app((s) => [...[...document.querySelectorAll('.tt-sheet')].at(-1).querySelectorAll('button')].find((x) => x.textContent.trim() === s)?.click(), s);
await step('website: the line is there, asks twice, nothing goes by mistake', async () => {
    await enter();
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); await menu();
        check(`${w}: last line of the Menu, easy to tap; no App lock in a browser`, await app(() => { const b = document.getElementById('menuDeleteAccount'); return !!b && !b.nextElementSibling && b.getBoundingClientRect().height >= 44 && !/App lock/.test(document.getElementById('tab-brand').innerText); }));
        await app(() => document.getElementById('menuDeleteAccount').click()); await wait(600);
        check(`${w}: says what goes`, /1,234 bills/.test(await top()) && /5 people/.test(await top()) && /30 days/.test(await top()) && !(await popupProblems('d')).length, [await top(), await popupProblems('d')]);
        await p.screenshot({ path: `${OUT}/${w}.png` });
        await tap('Delete my account'); await wait(300);
        check(`${w}: asks again`, /Delete your account\?/.test(await top()) && !calls.includes('delete'), calls);
        await tap('Go back'); await wait(200); await tap('Keep my account'); await wait(400);
        check(`${w}: kept`, !(await top()) && !calls.includes('delete'));
    }
});
await step('deleted: the server is asked once and this phone is emptied', async () => {
    await app(() => document.getElementById('menuDeleteAccount').click()); await wait(600); await tap('Delete my account'); await wait(300); await tap('Yes, delete it'); await wait(4000);
    check('asked once, phone emptied', calls.filter((c) => c === 'delete').length === 1 && await app(() => !localStorage.getItem('drillrig_access_v1')), calls);
});
await step('after the last day the same phone hears that it is done, once (SQL 0098)', async () => {
    check('the phone kept a receipt', calls.includes('word 48') && await app(() => !!localStorage.getItem('drillrig_account_gone')), calls);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(4500);
    check('not asked before the day', !calls.includes('gone'));
    await app(() => { const g = JSON.parse(localStorage.getItem('drillrig_account_gone')); g.due = new Date(Date.now() - 864e5).toISOString(); localStorage.setItem('drillrig_account_gone', JSON.stringify(g)); });
    await p.reload({ waitUntil: 'networkidle0' }); await wait(4500);
    check('it says so', /Your account is deleted/.test(await top()) && /gone for good/.test(await top()), await top());
    await p.screenshot({ path: `${OUT}/gone.png` });
    await tap('OK'); await p.reload({ waitUntil: 'networkidle0' }); await wait(4500);
    check('only once', calls.filter((c) => c === 'gone').length === 1, calls);
});
await step('iPhone app: App lock', async () => {
    await p.evaluateOnNewDocument(() => { let on = false; window.Capacitor = { getPlatform: () => 'ios', Plugins: { DrillRig: { lockState: async () => ({ on, kind: 'Face ID' }), lockSet: async (o) => { on = o.on; return { on, kind: 'Face ID' }; } } } }; });
    await enter(); await menu();
    await app(() => window.boreBillApp.openAppLock()); await wait(400); await tap('Turn on Face ID'); await wait(400);
    check('turned on', /Face ID is on/.test(await top()), await top());
});
await finish();
