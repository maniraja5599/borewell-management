// Our own number pad on every number box of a finger phone (owner, 23 Dec 2026). Real finger taps.
//   npx vite preview --port 4173   ·   node e2e/numpad.e2e.mjs
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, openTile, closeSheets } = await startHarness('numpad');
await freshCompany();

const st = () => app(() => {
    const pad = document.querySelector('.np-pad'); const a = document.activeElement;
    const r = a?.getBoundingClientRect?.(); const top = pad?.getBoundingClientRect().top;
    return { open: !!pad, show: pad?.querySelector('strong').textContent, label: pad?.querySelector('small').textContent, next: pad ? !pad.querySelector('.np-next').hidden : false,
        sign: pad ? !pad.querySelector('.np-sign').hidden : false, id: a?.id || a?.className, mode: a?.inputMode, val: a?.value, above: !!pad && r.bottom <= top + 1 && r.top >= 0, gap: pad ? Math.round(top - r.bottom) : null, bottom: pad ? Math.round(innerHeight - pad.getBoundingClientRect().bottom) : null };
});
async function tapAt(sel, pick = 0) {
    const pt = await app((s, i) => { const n = [...document.querySelectorAll(s)].filter((x) => x.getClientRects().length).at(i); if (!n) return null; if (!n.closest('.np-pad')) n.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel, pick);
    if (!pt) throw new Error(`no ${sel}`);
    await p.touchscreen.tap(pt.x, pt.y);
}
const keys = async (s) => { for (const k of s) await tapAt(`.np-pad .ap-key[data-k="${k}"]`); };
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` });

await step('N1 customer mobile', async () => {
    await app(() => window.boreBillApp.openCustomerPopupModal({})); await wait(400);
    await tapAt('#crmCustPhone'); await wait(300);
    let s = await st(); await shot('N1');
    check('N1 pad opens, the phone keyboard does not', s.open && s.mode === 'none' && s.id === 'crmCustPhone' && s.bottom === 0, s);
    check('N1a2 Chrome on Android: its keyboard is told to stay away (inputmode alone is not enough)', await app(() => document.getElementById('crmCustPhone').getAttribute('virtualkeyboardpolicy')) === 'manual');
    check('N1a3 the same on the New Bill boxes: the cursor goes to Depth by itself after a customer', await app(() => ['totalDepth', 'baseDrillingRate', 'pvc7Length', 'oldBoreDepth', 'billBoreBataInput'].filter((i) => { const b = document.getElementById(i); return !b || b.inputMode !== 'none' || b.getAttribute('virtualkeyboardpolicy') !== 'manual'; }).join()) === '');
    check('N1b the box stays above the pad', s.above, s);
    await keys('9842712345'); await wait(120); s = await st();
    check('N1c ten digits typed', s.val === '9842712345' && s.show === '9842712345', s);
    await keys('6'); s = await st(); check('N1d not more than the box holds', s.val === '9842712345', s);
    await keys('⌫'); await wait(80); s = await st(); check('N1e delete one', s.val === '984271234', s);
    await tapAt('.np-done'); await wait(200); s = await st(); check('N1f Done puts the pad away', !s.open && s.id !== 'crmCustPhone', s);
    await tapAt('#crmCustPhone'); await wait(200); await keys('5'); s = await st(); check('N1g a phone number goes on at the end', s.val === '9842712345', s);
    const before = await app(() => history.length > 0 && !!document.querySelector('.np-pad'));
    await p.goBack().catch(() => {}); await wait(300);
    const after = await app(() => ({ pad: !!document.querySelector('.np-pad'), form: document.getElementById('crmCustomerFormDrawer')?.style.display }));
    check('N1h Back closes only the pad', before && !after.pad && after.form !== 'none', after);
    await app(() => window.boreBillApp.closeCustomerPopupModal()); await wait(200);
});

await step('N2 staff wage, next and save', async () => {
    await app(() => { window.boreBillApp.saveToStorage('borebill_workers', [{ id: 'w1', name: 'Selvam', type: 'operator', active: true, createdAt: 1 }]); });
    await app(() => { const a = window.boreBillApp; const d = new Date().toISOString().slice(0, 10); a.saveToStorage('borebill_stock', [{ id: 's1', type: 'opening', date: d, casing1Ft: 2400, casing2Ft: 600, createdAt: 'x' }]); });
    await openTile('Staff'); await wait(300);
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Add staff/i.test(b.textContent))?.click()); await wait(500); await shot('N2a');
    const boxes = await app(() => [...document.querySelectorAll('.tt-sheet input')].filter((i) => i.getClientRects().length && i.inputMode).map((i) => [i.id, i.inputMode]));
    await tapAt('.tt-sheet input[id^="sfPhone"]'); await wait(300); const s = await st(); await shot('N2');
    check('N2 staff mobile: above the pad, Next shown', s.open && s.above && s.next, { s, boxes });
    await tapAt('.np-next'); await wait(300); const t = await st(); await shot('N2b');
    check('N2b Next goes to the next number box', t.open && t.id !== s.id && t.above, t);
    await closeSheets(); await wait(200); check('N2c no pad left when the form is gone', !(await st()).open);
});

await step('N3 stock: price, minus, fast typing', async () => {
    await app(() => window.boreBillApp.openPurchase({ tab: 'pipes' })); await wait(400);
    const has = await app(() => !!document.getElementById('shCost'));
    if (!has) { check('N3 purchase form', false, await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.slice(0, 400))); return; }
    await tapAt('#shCount'); await wait(300); let s = await st();
    check('N3 the count is marked: the first key writes a new one', s.val === '1' && s.show === '1' && await app(() => !!document.querySelector('.np-show .is-fresh')), s);
    await keys('40'); await wait(120); s = await st(); check('N3b 40 pipes', s.val === '40', s); await tapAt('.np-done'); await wait(300); await tapAt('#shCount'); await wait(300); await keys('⌫'); await wait(120); s = await st(); check('N3b2 delete as the first key takes one digit, not the number', s.val === '4', s); await keys('0'); await wait(120);
    await tapAt('.np-next'); await wait(300); s = await st();
    const ms = await app(() => { // 30 keys, each on finger-down
        const ks = ['1', '8', '5', '0', '⌫', '⌫'].map((k) => document.querySelector(`.np-pad [data-k="${k}"]`));
        const t = performance.now();
        for (let i = 0; i < 30; i++) ks[i % 6].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' }));
        return performance.now() - t;
    });
    await wait(150); s = await st(); await shot('N3');
    check('N3c a key takes less than 2 ms', ms / 30 < 2, `${(ms / 30).toFixed(2)} ms`);
    check('N3d the box and the pad show the same', s.val === s.show.replace(/,/g, ''), s);
    await closeSheets(); await closeSheets();
});

await step('N4 New Bill: a box on the page, its rate, other boxes keep their own keypad', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(400);
    await app(() => { const a = window.boreBillApp; a.customers = [{ id: 'c1', name: 'Murugan', phone: '+919842123456', village: 'Pallipalayam', createdAt: 'x' }]; a.saveToStorage('borebill_customers', a.customers); a.selectCustomerIntoBill(a.customers[0], 'Pallipalayam'); }); await wait(500);
    await tapAt('#totalDepth'); await wait(400);
    await shot('N4a');
    check('N4 depth opens its own keypad box, not two', await app(() => !!document.querySelector('.dp-sheet') && !document.querySelector('.np-pad')));
    await app(() => document.querySelector('.dp-done')?.click()); await wait(300);
    await app(() => window.boreBillApp.switchTab('tab-rates', false, false)); await wait(400);
    await app(() => document.querySelector('#tab-rates [data-item-rate], #tab-rates .rit-rate-in')?.scrollIntoView());
    await shot('N4');
});

await step('N5 company: diesel point, page kept above', async () => {
    await app(() => { document.body.insertAdjacentHTML('beforeend', '<div class="tm-overlay tt-x" id="npT"><div class="tm-sheet tt-sheet" style="background:#fff"><h3>Test</h3><div style="height:700px"></div><label>Rate ₹ <input class="tt-input" id="npA" type="number" inputmode="decimal" value="12"></label><button id="npSave" type="button" style="display:block;margin:20px 0">Save</button><input class="tt-input" id="npB" type="number" inputmode="decimal" data-pad="signed"></div></div>');
        window.__in = 0; window.__ch = []; window.__saved = null; const a = document.getElementById('npA'); a.addEventListener('input', () => { window.__in += 1; }); a.addEventListener('change', () => window.__ch.push(a.value)); document.getElementById('npSave').addEventListener('click', () => { window.__saved = [a.value, window.__ch.length]; }); });
    await wait(700); await tapAt('#npA'); await wait(300); let s = await st(); await shot('N5');
    check('N5 decimal box in a long popup is above the pad', s.open && s.above && s.label === 'Rate ₹', s);
    await keys('94.5'); await wait(120); s = await st(); check('N5b 94.5', s.val === '94.5' && s.show === '94.5', s);
    await keys('0'); await wait(320); await tapAt('#npSave'); await wait(300);
    const r = await app(() => ({ saved: window.__saved, pad: !!document.querySelector('.np-pad'), ch: window.__ch }));
    check('N5c Save right after a key: gets the number, one change, pad gone', r.saved && Number(r.saved[0]) === 94.5 && r.saved[1] === 1 && r.ch.length === 1 && !r.pad, r);
    await tapAt('#npB'); await wait(300); s = await st(); check('N5d minus key only on count changes', s.sign, s);
    await tapAt('.np-sign'); await wait(350); await keys('8'); await wait(100); s = await st(); check('N5e -8', s.val === '-8' && s.show === '−8', s);
    await p.keyboard.type('5'); await wait(100); s = await st(); check('N5f a real keyboard types too', s.val === '-85' && s.show === '−85', s);
    await app(() => document.getElementById('npT').remove()); await p.touchscreen.tap(200, 100); await wait(250);
    check('N5g popup gone = pad gone, page back to normal', await app(() => !document.querySelector('.np-pad') && !document.documentElement.classList.contains('np-open') && !document.documentElement.classList.contains('kb-fit') && !document.body.classList.contains('keyboard-open')));
});
await finish();
