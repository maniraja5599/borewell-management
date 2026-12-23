// A fast typist: the first digit goes in before the app has moved the cursor to Drilling Depth.
// The app selected the box again 80 ms after a customer was picked, so the next key wiped it (400 became 00).
import { startHarness, wait } from './harness.mjs';

const { p, app, check, freshCompany, finish } = await startHarness('typefast');
await freshCompany();

const typeFrom = (id) => app((id) => { const e = document.getElementById(id); e.focus(); return e.value; }, id);
const newBill = async () => { await app(() => window.boreBillApp.startNewBill({ fresh: true, quiet: true })); await wait(350); };
const pick = (site) => app((site) => window.boreBillApp.selectCustomerIntoBill({ name: 'Mani', phone: '+919876543210' }, site), site);

for (const gap of [0, 20, 40]) {
    await newBill();
    await pick('Erode');
    if (gap) await wait(gap);
    await typeFrom('totalDepth');
    await p.keyboard.press('4');
    await wait(130);
    await p.keyboard.press('0'); await p.keyboard.press('0');
    const v = await app(() => document.getElementById('totalDepth').value);
    check(`T1 customer picked, typed after ${gap} ms: 400 stays 400`, v === '400', v);
}

await newBill();
await pick('Erode');
await typeFrom('pvc7Length');
await wait(130);
await p.keyboard.press('2'); await p.keyboard.press('0');
const two = await app(() => [document.getElementById('totalDepth').value, document.getElementById('pvc7Length').value, document.activeElement.id].join('|'));
check('T2 already in the casing box: the cursor is not pulled back to depth', two === '|20|pvc7Length', two);

await finish();
