// Rig units phase 1a (v2.58): vehicles & machines, guided set-up, Bills card, Menu → Vehicles.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/units.e2e.mjs                               (in another)
// A: no card before the first bill; card after it (not a popup on New Bill).
// B: Start → rig (number, km, hrs) → support (Yes, 1) → extras (bike, compressor, own type) → one
//    question each; Back keeps answers; Skip leaves a question; end shows what was skipped.
// C: "In 3 days" hides the card; Continue asks only what is left.
// D: Menu → Vehicles lists them; Add vehicle offers the own type again; nothing on the bill.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, clickId, finish } = await startHarness('units');

const top = `[...document.querySelectorAll('.tt-overlay')].pop()`;
const sheetText = () => app((ts) => eval(ts)?.textContent.replace(/\s+/g, ' ') || '', top);
const clickBtn = (re) => app((ts, src) => { const b = [...(eval(ts)?.querySelectorAll('button') || [])].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, top, re.source);
const pickChip = (name, value) => app((n, v) => { const i = [...document.querySelectorAll(`input[name="${n}"]`)].find((x) => x.value === v); if (!i) return false; i.click(); return true; }, name, value);
const type = async (id, v) => { await p.$eval(`#${id}`, (e) => { e.value = ''; e.focus(); }); await p.type(`#${id}`, String(v)); };
const val = (id) => app((id) => document.getElementById(id)?.value ?? null, id);
const card = () => app(() => { const c = document.getElementById('unitSetupCard'); return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ') : ''; });

await freshCompany();

await step('A card waits for the first bill', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    check('A1 no bills yet: no set-up card', (await card()) === '');
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300);
    await app(() => window.boreBillApp.selectCustomerIntoBill({ name: 'Vasan', phone: '' })); await wait(300);
    await app(() => { const d = document.getElementById('totalDepth'); d.value = '450'; d.dispatchEvent(new Event('input', { bubbles: true })); d.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(300);
    await clickId('saveBillHistoryBtn'); await wait(1000);
    await app(() => { const pop = document.getElementById('billPreviewPopup'); if (pop && !pop.hidden) window.boreBillApp.closeBillPreviewPopup?.(); });
    const onBill = await app(() => !!document.querySelector('#tab-bill #unitSetupCard, .tt-overlay'));
    check('A2 nothing pops up over New Bill', !onBill);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    const c = await card();
    check('A3 after the first bill Bills shows "Add your rig\'s vehicles"', /Add your rig's vehicles/.test(c) && /Not printed on bills/.test(c), c);
    await p.screenshot({ path: `${OUT}/A3-card.png` });
});

await step('B guided set-up', async () => {
    await app(() => [...document.querySelectorAll('#unitSetupCard button')].find((b) => /Start/.test(b.textContent)).click()); await wait(400);
    check('B1 opens on the rig question', /Rig vehicle/.test(await sheetText()) && /Question 1 of 3/.test(await sheetText()), (await sheetText()).slice(0, 160));
    await p.screenshot({ path: `${OUT}/B1-rig.png` });
    await type('unsRigNo', 'tn45ab 1234'); await type('unsRigKm', '62300');
    await clickBtn(/^Next$/); await wait(300);
    check('B2 support question', /Does the rig have a support vehicle/.test(await sheetText()));
    await pickChip('unsSup', '1'); await wait(150);
    await type('unsSupNo0', 'TN 45 CD 5678');
    await p.screenshot({ path: `${OUT}/B2-support.png` });
    await clickBtn(/^Back$/); await wait(300);
    check('B3 Back goes to the rig with its answers kept', (await val('unsRigNo')) === 'TN45AB 1234' && (await val('unsRigKm')) === '62300', { no: await val('unsRigNo'), km: await val('unsRigKm') });
    await clickBtn(/^Next$/); await wait(300);
    await pickChip('unsSup', '1'); await wait(150);
    await type('unsSupNo0', 'TN 45 CD 5678'); await type('unsSupKm0', '114800');
    await clickBtn(/^Next$/); await wait(300);
    check('B4 "Anything else" question', /Anything else with this rig/.test(await sheetText()));
    await pickChip('unsExtra', 'bike'); await pickChip('unsExtra', 'compressor');
    await clickBtn(/New type/); await wait(150);
    await type('unsNewType', 'Water tanker'); await pickChip('unsNewM', 'km');
    await clickBtn(/Add type/); await wait(200);
    const ticked = await app(() => [...document.querySelectorAll('input[name="unsExtra"]:checked')].map((i) => i.value));
    check('B5 own type made and ticked', ticked.includes('c_water_tanker') && ticked.includes('bike') && ticked.includes('compressor'), ticked);
    await p.screenshot({ path: `${OUT}/B5-extras.png` });
    await clickBtn(/^Next$/); await wait(300);
    const t6 = await sheetText();
    check('B6 one question per new item (bike first), count grows to 6', /Bike/.test(t6) && /Question 4 of 6/.test(t6), t6.slice(0, 120));
    await type('unsVkm', '18450');
    await p.keyboard.press('Enter'); await wait(300); // keyboard "next" on the last box = Next
    check('B7 Enter on the last box went to the next question; compressor asks the hour meter', /Compressor/.test(await sheetText()) && !!(await app(() => document.getElementById('unsVhrs'))));
    await clickBtn(/^Skip/); await wait(300);
    check('B8 Skip moves on to the water tanker', /Water tanker/.test(await sheetText()));
    await clickBtn(/^Next$/); await wait(300);
    const end = await sheetText();
    check('B9 end: ready + skipped list', /is ready/.test(end) && /Rig vehicle · hour meter/.test(end) && /Compressor · hour meter/.test(end) && /Bike · number/.test(end) && /Water tanker · number/.test(end), end.slice(0, 400));
    check('B9b support vehicle filled, not listed as skipped', !/Support vehicle · number/.test(end));
    await p.screenshot({ path: `${OUT}/B9-end.png` });
    await clickBtn(/Add now/); await wait(300);
    check('B10 "Add now" jumps to that question', /Rig vehicle/.test(await sheetText()) && (await val('unsRigNo')) === 'TN45AB 1234');
    await type('unsRigHrs', '7140');
    await clickBtn(/^Next$/); await wait(300);
    // walk to the end again with Next
    for (let i = 0; i < 6 && !/is ready|all set/.test(await sheetText()); i++) { await clickBtn(/^Next$/); await wait(250); }
    const end2 = await sheetText();
    check('B11 the rig hour meter is no longer skipped', /is ready/.test(end2) && !/Rig vehicle · hour meter/.test(end2), end2.slice(0, 300));
    await pickChip('unsRemind', '3days');
    await clickBtn(/^Done$/); await wait(400);
    check('B12 Done closes the set-up', !(await app(() => !!document.querySelector('.tt-overlay'))));
});

await step('C reminder', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    check('C1 "In 3 days": no card today', (await card()) === '');
    // three days later
    await app(() => { const RealDate = Date; const t = new RealDate('2030-01-01T09:00:00').getTime(); window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; });
    await app(() => window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'))); await wait(300);
    const c = await card();
    check('C2 later: "Finish rig set-up · 4 left" (bike no., compressor hrs, tanker no. + km)', /Finish rig set-up · 4 left/.test(c) && /\+1 more/.test(c), c);
    await p.screenshot({ path: `${OUT}/C2-finish.png` });
    await app(() => [...document.querySelectorAll('#unitSetupCard button')].find((b) => /Continue/.test(b.textContent)).click()); await wait(400);
    const t = await sheetText();
    check('C3 Continue asks only what is left (3 questions)', /Question 1 of 3/.test(t) && /Bike/.test(t), t.slice(0, 120));
    // phone back button (TWA = browser history back)
    const url0 = await app(() => location.href);
    await clickBtn(/^Skip/); await wait(300);
    check('C4 Skip → question 2', /Question 2 of 3/.test(await sheetText()));
    await app(() => history.back()); await wait(400);
    check('C5 phone back = Back: question 1 again', /Question 1 of 3/.test(await sheetText()) && /Bike/.test(await sheetText()), (await sheetText()).slice(0, 80));
    await app(() => history.back()); await wait(400);
    check('C6 phone back on question 1 closes the set-up, app stays', !(await app(() => !!document.querySelector('.tt-overlay'))) && (await app(() => location.href)) === url0);
});

await step('D Menu → Vehicles', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const tile = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Vehicles/.test(b.textContent))?.textContent.replace(/\s+/g, ' '));
    check('D1 Menu tile "Vehicles" with the count', /Vehicles\s*5 vehicles/.test(tile || ''), tile);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Vehicles/.test(b.textContent)).click()); await wait(400);
    const s = await sheetText();
    check('D2 list shows all five with numbers and readings', /TN45AB 1234/.test(s) && /62,300 km/.test(s) && /7,140 hrs/.test(s) && /Water tanker/.test(s) && /own type/.test(s), s.slice(0, 400));
    await p.screenshot({ path: `${OUT}/D2-list.png` });
    await clickBtn(/Add vehicle \/ machine/); await wait(400);
    const chipsNow = await app(() => [...document.querySelectorAll('input[name="unTypenew"]')].map((i) => i.value));
    check('D3 Add offers the own type again', chipsNow.includes('c_water_tanker') && chipsNow.includes('generator'), chipsNow);
    await pickChip('unTypenew', 'generator'); await wait(100);
    check('D4 generator shows hours, not km', await app(() => !document.getElementById('unHrsnew').closest('.tt-field').hidden && document.getElementById('unKmnew').closest('.tt-field').hidden));
    await app(() => document.querySelector('.tt-overlay:last-of-type .tt-head-save')?.click()); await wait(400);
    check('D5 saved: back on the list', /Vehicles & machines/.test(await sheetText()) && (await app(() => document.querySelectorAll('.tt-overlay').length)) === 1);
    await app(() => history.back()); await wait(400);
    check('D6 phone back closes the Vehicles list', (await app(() => document.querySelectorAll('.tt-overlay').length)) === 0);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});

await step('E nothing on the bill', async () => {
    const html = await app(() => document.getElementById('billPaper')?.textContent || document.body.textContent);
    check('E1 the rig number is not on the bill paper', !/TN45AB 1234/.test(await app(() => [...document.querySelectorAll('.bill-paper, #billPaper, .pdf-a4-export-sheet')].map((e) => e.textContent).join(' '))));
});

await finish();
