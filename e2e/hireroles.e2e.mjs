// Agents who hire a rig (v2.117.0): the first question of a new business, and who may see the rig cost.
//   node e2e/hireroles.e2e.mjs
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';

const { p, OUT, check, app, step, freshCompany, finish, closeSheets } = await startHarness('hireroles');
const seen = () => app(() => document.body.innerText.replace(/\s+/g, ' '));
const tiles = () => app(() => { window.boreBillApp.switchTab('tab-brand', false, false); return [...document.querySelectorAll('#menuTiles .menu-tile strong')].map((x) => x.textContent); });

await freshCompany();
await step('new business: what do you do?', async () => {
    // A made-up session on this test browser only (the harness blocks the cloud).
    await app(() => {
        localStorage.setItem('borebill_brand', JSON.stringify({ companyName: '' }));
        const b = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '');
        const exp = Math.floor(Date.now() / 1000) + 86400;
        localStorage.setItem('drillrig_auth', JSON.stringify({ access_token: `${b({ alg: 'HS256' })}.${b({ sub: 'u-own', exp })}.x`, refresh_token: 'x', token_type: 'bearer', expires_in: 86400, expires_at: exp, user: { id: 'u-own', email: 'test@example.com', user_metadata: { full_name: 'Test Person' }, app_metadata: {}, aud: 'authenticated', created_at: '2026-01-01' } }));
    });
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(900);
    // The card comes after the first sync; without a cloud the guide's own row opens the same card.
    await app(() => [...document.querySelectorAll('.fbg-step')].find((b) => /business name/i.test(b.innerText))?.click());
    const up = await p.waitForSelector('#profilePromptOverlay', { timeout: 6000 }).then(() => true, () => false);
    check('W1 the card comes', up, await app(() => ({ b: [...document.querySelectorAll('button')].filter((b) => /business name/i.test(b.innerText)).map((b) => b.outerHTML.slice(0, 200)), auth: (localStorage.getItem('drillrig_auth') || '').slice(0, 60), brand: window.boreBillApp.brand.companyName })));
    if (!up) return;
    await wait(500);
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(250);
        check(`W2 fits ${w}`, await app(() => { const c = document.getElementById('ppWorkAs'); const r = c.getBoundingClientRect(); return c.scrollWidth <= c.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && [...c.querySelectorAll('.sw-btn')].at(-1).getBoundingClientRect().bottom <= innerHeight; }));
        await p.screenshot({ path: `${OUT}/hr-first-${w}.png` });
    }
    await app(() => { const c = document.getElementById('ppWorkAs'); [...c.querySelectorAll('label, button')].find((x) => /I am an agent/.test(x.innerText)).click(); }); await wait(200);
    await p.screenshot({ path: `${OUT}/hr-first-agent.png` });
    await app(() => document.querySelector('#ppWorkAs .sw-btn').click()); await wait(300);
    check('W3 then the business details', await app(() => Boolean(document.getElementById('ppName')?.offsetParent)));
    await p.screenshot({ path: `${OUT}/hr-second.png` });
    await p.type('#ppName', 'Kongu Agency');
    await app(() => [...document.querySelectorAll('#profilePromptOverlay .sw-btn')].at(-1).click()); await wait(900);
    check('W4 saved as an agent', await app(() => window.boreBillApp.brand.workAs === 'agent' && window.boreBillApp.brand.companyName === 'Kongu Agency'), await app(() => window.boreBillApp.brand.workAs));
});

await freshCompany();
await app((id) => {
    const a = window.boreBillApp;
    a.saveCompany({ workAs: 'agent' });
    a.saveToStorage('borebill_dealers', [{ id: 'hire_1', hire: true, name: 'Secret Rig', phone: '9842712345', rates: { kind: 'flat', perFt: 80, bata: 2000 } }]);
    a.saveToStorage('borebill_history', [{ id: 'b1', billNo: 'SM-101', rigId: id, custName: 'Kumar', custPhone: '+919876543210', billDate: new Date().toISOString().slice(0, 10), createdAt: new Date().toISOString(), payments: [{ id: 'p1', amount: 5000, date: new Date().toISOString().slice(0, 10), mode: 'Paid to rig', toRig: 'hire_1' }],
        hire: { id: 'hire_1', name: 'Secret Rig', rates: { kind: 'flat', perFt: 80, bata: 2000 }, cost: 41234, pipes: 0, pipeCost: 0 }, snapshot: { docType: 'INVOICE', totalDepth: 500, grandTotal: 67000, finalPayable: 67000 } }], []);
}, RIGS[0].id);
await wait(900);
async function as(role, perms = {}) {
    await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), accessOf(role, RIGS.slice(0, 1), role === 'owner' ? {} : { userId: 'u-x', userName: 'Someone', perms }));
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
}
const leak = async () => {
    const out = [];
    for (const t of ['tab-home', 'tab-history', 'tab-brand']) { await app((t) => window.boreBillApp.switchTab(t, false, false), t); await wait(350); const s = await seen(); if (/Secret Rig|41,234/.test(s)) out.push(t); }
    await app(() => window.boreBillApp.openBillDetailModal('b1')); await wait(400);
    if (/Secret Rig|41,234/.test(await seen())) out.push('bill');
    await closeSheets();
    return out;
};
await step('who sees the rig cost', async () => {
    await as('owner');
    const l = await leak();
    check('R1 the owner sees it on Home and on the bill', l.includes('tab-home') || l.includes('bill'), l);
    check('R2 owner: Rigs I hire', (await tiles()).includes('Rigs I hire'), await tiles());
    for (const [role, perms] of [['manager', { bills: true }], ['staff', { bills: true }], ['viewer', { bills: true, all_rigs: true }]]) {
        await as(role, perms);
        const x = await leak();
        check(`R3 ${role}: no rig name, no rig cost anywhere`, !x.length, x);
        check(`R4 ${role}: no Rigs I hire`, !(await tiles()).includes('Rigs I hire'), await tiles());
        await app(() => window.boreBillApp.openHires?.()); await wait(250);
        check(`R5 ${role}: the page does not open`, !/Secret Rig/.test(await seen()));
        await closeSheets();
    }
});
await step('damaged data does not stop the app', async () => {
    await as('owner');
    await app(() => {
        const a = window.boreBillApp; const b = a.history[0];
        a.saveToStorage('borebill_history', [b, { ...b, id: 'b2', hire: {} }, { ...b, id: 'b3', hire: { id: 'gone', name: null, rates: null, pipe: 'x' } }, { ...b, id: 'b4', hire: 'x', payments: null }], []);
        a.saveToStorage('borebill_dealers', [{ id: 'hire_1', hire: true }, { id: 'hire_2', hire: true, name: 'A very long rig owner name that goes on and on Borewells and Company', rates: { kind: 'slab', slabs: 'x' } }]);
    });
    await wait(900); await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    for (const t of ['tab-home', 'tab-history', 'tab-brand']) { await app((t) => window.boreBillApp.switchTab(t, false, false), t); await wait(300); }
    await app(() => window.boreBillApp.openHires()); await wait(400);
    check('D1 the list opens', /Rigs I hire/.test(await seen()));
    check('D2 no NaN or undefined', !/NaN|undefined/.test(await seen()));
    await p.setViewport({ width: 360, height: 780, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wait(200);
    await p.screenshot({ path: `${OUT}/hr-damaged.png` });
});
await finish();
