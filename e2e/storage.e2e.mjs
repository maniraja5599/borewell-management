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
    await app(() => document.getElementById('storageCard').click()); await wait(700);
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
    const f = await app(() => { const c = document.getElementById('storageCard'); const r = c.getBoundingClientRect(); return { inPage: !!c.closest('.tt-sheet'), right: r.right <= innerWidth, wide: document.documentElement.scrollWidth <= innerWidth, h: Math.round(r.height) }; });
    check('ST7 card in the Notifications page, inside 360 px, page not wider than the screen', f.inPage && f.right && f.wide && f.h > 40, f);
    await p.screenshot({ path: `${OUT}/ST7-360.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(300);
});
await finish();
