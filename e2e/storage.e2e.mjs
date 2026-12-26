// Phone storage card (v2.83.0, owner 1-A 2-B 3-A): a save fails → red card first in the Reminders box
// (says whether the data is in the cloud), 🔔 red, goes in the phone message; saves work again → card
// goes; 90 % full → "Phone storage N% full" early. Tap → Backup.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish } = await startHarness('storage');
const card = () => app(() => {
    const c = document.getElementById('storageCard');
    const b = document.getElementById('headerBellBtn');
    const list = [...document.querySelectorAll('.rm-list > [id]')].filter((x) => !x.hidden).map((x) => x.id);
    return { shown: !!c && !c.hidden, text: c?.innerText.replace(/\s+/g, ' ') || '', red: c?.classList.contains('is-full'), first: list[0], bell: b?.classList.contains('has-n'), tone: b?.dataset.tone };
});
const bills = () => app(() => window.boreBillApp.switchTab('tab-history'));

await freshCompany();
await step('ST1 room on the phone: no card', async () => {
    await bills(); await wait(2800);
    check('ST1 no storage card', !(await card()).shown, await card());
});
await step('ST2 a save fails (storage full): red card first, not signed in → "Not in the cloud", bell red', async () => {
    await app(() => {
        window.__realSet = Storage.prototype.setItem;
        Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; };
        const app = window.boreBillApp;
        window.__saved = app.saveToStorage('borebill_brand', { ...app.brand, name: 'Changed' });
    });
    await wait(900); await bills(); await wait(900);
    const c = await card();
    check('ST2a save returned false', (await app(() => window.__saved)) === false);
    check('ST2b red card "Phone storage full: not saved on this phone", first in the box', c.shown && c.red && c.first === 'storageCard' && /Phone storage full: not saved on this phone/.test(c.text), c);
    check('ST2c says "Not in the cloud: download a backup now" and how to free space', /Not in the cloud: download a backup now/.test(c.text) && /Free space on the phone/.test(c.text), c.text);
    check('ST2d 🔔 on, red', c.bell && c.tone === 'red', c);
    await p.screenshot({ path: `${OUT}/ST2-card.png` });
});
await step('ST3 phone message carries it (kind storage)', async () => {
    const t = await app(() => {
        const c = document.getElementById('storageCard');
        return { title: c.querySelector('strong')?.textContent, small: c.querySelector('small')?.textContent };
    });
    check('ST3 card has a title and a line for the message', /not saved/.test(t.title || '') && /Not in the cloud/.test(t.small || ''), t);
});
await step('ST4 tap → Menu → Backup', async () => {
    await app(() => document.getElementById('headerBellBtn').click()); await wait(500);
    await app(() => document.querySelector('.tt-sheet .nt-todo .nr-row').click()); await wait(700);
    const v = await app(() => { const x = document.getElementById('set-view-vault'); return !!x && x.offsetParent !== null; });
    check('ST4 Backup screen open', v);
});
await step('ST5 saves work again → card goes', async () => {
    await app(() => { Storage.prototype.setItem = window.__realSet; });
    await bills(); await wait(900);
    check('ST5 card hidden', !(await card()).shown, await card());
});
await step('ST6 nearly full (95 %) → amber "Phone storage 95% full"', async () => {
    await app(() => { navigator.storage.estimate = async () => ({ usage: 95, quota: 100 }); });
    await bills(); await wait(900);
    const c = await card();
    check('ST6 amber card "Phone storage 95% full" with the cloud line', c.shown && !c.red && /Phone storage 95% full/.test(c.text) && /download a backup soon/.test(c.text), c);
    await p.screenshot({ path: `${OUT}/ST6-near.png` });
});
await step('ST7 360 px phone: the card fits in the Notifications page (no text cut, nothing off the screen)', async () => {
    await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await bills(); await wait(700);
    await app(() => document.getElementById('headerBellBtn').click()); await wait(600);
    const f = await app(() => { const c = document.querySelector('.tt-sheet .nt-todo .nr-row'); const r = c.getBoundingClientRect(); return { inPage: /Phone storage 95% full/.test(c.innerText), right: r.right <= innerWidth, wide: document.documentElement.scrollWidth <= innerWidth, h: Math.round(r.height) }; });
    check('ST7 card in the Notifications page, inside 360 px, page not wider than the screen', f.inPage && f.right && f.wide && f.h > 40, f);
    await p.screenshot({ path: `${OUT}/ST7-360.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(300);
});
await step('ST8 the phone drops the storage connection while the app is open: the next save connects again', async () => {
    await p.evaluateOnNewDocument(() => {
        window.__conns = [];
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a); r.addEventListener('success', () => window.__conns.push(r.result)); return r; };
    });
    await p.reload({ waitUntil: 'load' }); await wait(2500);
    const n = await app(() => {
        const open = window.__conns.length;
        window.__conns.forEach((c) => c.close());
        const a = window.boreBillApp;
        a.saveToStorage('borebill_customers', [{ id: 'st8', name: 'After the drop', phone: '9000000008' }, ...(a.customers || [])]);
        return open;
    });
    await wait(1500);
    const s = await app(() => ({ ...window.drillrigStorageStatus(), conns: window.__conns.length }));
    check('ST8a connected again, nothing waits', n > 0 && s.conns === n + 1 && s.mode === 'indexeddb' && s.pending === 0, { n, ...s });
    await p.reload({ waitUntil: 'load' }); await wait(2500);
    check('ST8b still there after the app is opened again', await app(() => window.boreBillApp.customers.some((c) => c.id === 'st8')));
});
await step('ST9 the phone removes the whole database while the app is open: everything is written again', async () => {
    const before = await app(async () => {
        const a = window.boreBillApp;
        await new Promise((res, rej) => { const r = indexedDB.deleteDatabase('drillrig-data'); r.onsuccess = res; r.onerror = rej; });
        a.saveToStorage('borebill_customers', [{ id: 'st9', name: 'After the removal', phone: '9000000009' }, ...(a.customers || [])]);
        return a.customers.length;
    });
    await wait(1500);
    const s = await app(() => window.drillrigStorageStatus());
    check('ST9a nothing waits', s.pending === 0 && s.mode === 'indexeddb', s);
    await p.reload({ waitUntil: 'load' }); await wait(2500);
    const ids = await app(() => window.boreBillApp.customers.map((c) => c.id));
    check('ST9b the old and the new customer are there', ids.includes('st8') && ids.includes('st9') && ids.length >= before, { ids, before });
});
await finish();
