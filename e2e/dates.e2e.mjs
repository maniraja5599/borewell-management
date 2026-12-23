// A date after today never gets saved where it cannot be (24 Dec 2026): an iPhone and a computer let it be
// picked or typed although the box says max = today. Boxes without a last day (papers) take any day.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/dates.e2e.mjs                               (in another)
import { startHarness, wait } from './harness.mjs';

const { check, app, step, freshCompany, finish } = await startHarness('dates');
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = ymd(new Date());
const LATER = ymd(new Date(Date.now() + 5 * 86400000));
const EARLIER = ymd(new Date(Date.now() - 5 * 86400000));
/** Put a day in the last popup's date box the way a phone's date wheel does, then leave the box. */
const pick = (v) => app((v) => {
    const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('input[type="date"]')].pop();
    b.focus(); b.value = v; b.dispatchEvent(new Event('input', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true })); b.blur();
    return { value: b.value, max: b.max };
}, v);
const press = (re) => app((src) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button, label')].filter((x) => new RegExp(src).test(x.innerText.trim())).pop(); b?.click(); return !!b; }, re.source);
const toast = () => app(() => document.body.innerText.includes('The date cannot be in the future.'));

await freshCompany();
await app(() => {
    window.boreBillApp.saveToStorage('borebill_tools', [{ id: 'h1', tool: 'hammer', size: '6.5', brand: 'Mission', code: '7', status: 'active', purchasedOn: '2026-01-01', rigId: 'local', price: 38000 }]);
});
await step('D1 a hammer that is finished', async () => {
    await app(() => window.boreBillApp.openStock()); await wait(400);
    await app(() => [...document.querySelectorAll('.tt-sheet .sh-card')].find((x) => /^Hammers/.test(x.innerText.trim())).click()); await wait(500);
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-item .tt-row')].find((x) => /Mission/.test(x.innerText)).click()); await wait(300);
    const opened = await press(/^Life over/); await wait(400);
    const before = await pick(EARLIER);
    check('D1 a day before today stays', opened && before.value === EARLIER && before.max === TODAY, { opened, before });
    const later = await pick(LATER); await wait(100);
    check('D1b a later day goes back to today and says why', later.value === TODAY && await toast(), later);
    await press(/^Life over/); await wait(400);
    const t = await app(() => window.boreBillApp.loadFromStorage('borebill_tools', []));
    check('D1c saved with today', t[0]?.finishedOn === TODAY, t[0]);
});
await step('D2 a box without a last day', async () => {
    const v = await app((LATER) => {
        const b = document.createElement('input'); b.type = 'date'; document.body.append(b);
        b.focus(); b.value = LATER; b.dispatchEvent(new Event('change', { bubbles: true })); b.blur();
        const got = b.value; b.remove(); return got;
    }, LATER);
    check('D2 any day is fine there', v === LATER, v);
});
await finish();
