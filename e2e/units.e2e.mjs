// Rig units phase 1a (v2.58): vehicles & machines, guided set-up, Bills card, Menu → Vehicles.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/units.e2e.mjs                               (in another)
// A: no card before the first bill; card after it (not a popup on New Bill).
// B: Start → rig (number, km, hrs) → support (Yes, 1) → extras (bike, compressor, own type) → one
//    question each; Back keeps answers; Skip leaves a question; end shows what was skipped.
// C: "In 3 days" hides the card; Continue asks only what is left.
// P (1b): papers questions per lorry / bike; Bills card 15 days before; Papers due; Renewed → Expenses.
// S (1c): service question per vehicle with a meter, then how often to ask readings; Bills card; Done → Expenses.
// D: Menu → Vehicles lists them; Add vehicle offers the own type again; nothing on the bill.
import { startHarness, wait } from './harness.mjs';

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const FC_DATE = inDays(9); // within 15 days → card
const INS_DATE = inDays(200);

const { p, OUT, check, app, step, freshCompany, clickId, finish } = await startHarness('units');

const top = `[...document.querySelectorAll('.tt-overlay')].pop()`;
const sheetText = () => app((ts) => eval(ts)?.textContent.replace(/\s+/g, ' ') || '', top);
const clickBtn = (re) => app((ts, src) => { const b = [...(eval(ts)?.querySelectorAll('button') || [])].find((x) => new RegExp(src).test(x.textContent.trim())); b?.click(); return !!b; }, top, re.source);
const pickChip = (name, value) => app((n, v) => { const i = [...document.querySelectorAll(`input[name="${n}"]`)].find((x) => x.value === v); if (!i) return false; i.click(); return true; }, name, value);
const setDate = (id, v) => app((id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); return !!e; }, id, v);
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
    check('B6 one question per new item (bike first); then 4 papers, 5 service, readings, value, loan (18)', /Bike/.test(t6) && /Question 4 of 18/.test(t6), t6.slice(0, 120));
    await type('unsVkm', '18450');
    await p.keyboard.press('Enter'); await wait(300); // keyboard "next" on the last box = Next
    check('B7 Enter on the last box went to the next question; compressor asks the hour meter', /Compressor/.test(await sheetText()) && !!(await app(() => document.getElementById('unsVhrs'))));
    await clickBtn(/^Skip/); await wait(300);
    check('B8 Skip moves on to the water tanker', /Water tanker/.test(await sheetText()));
    await clickBtn(/^Next$/); await wait(300);
    const pt = await sheetText();
    check('P1 papers of the rig vehicle: all five lorry papers', /Papers · Rig vehicle/.test(pt) && /Insurance · valid till/.test(pt) && /Road tax/.test(pt) && /FC \(fitness\)/.test(pt) && /PUC/.test(pt) && /Permit/.test(pt), pt.slice(0, 300));
    check('P1b an empty date box says "Tap to pick date" (Android shows nothing)', await app(() => { const w = document.getElementById('unsP1').closest('.pp-date-wrap'); return !w.classList.contains('has-val') && getComputedStyle(w.querySelector('.pp-date-ph')).display !== 'none'; }));
    await setDate('unsP0', INS_DATE); await setDate('unsP2', FC_DATE);
    check('P1c the hint goes away once a date is picked', await app(() => document.getElementById('unsP0').closest('.pp-date-wrap').classList.contains('has-val')));
    await p.screenshot({ path: `${OUT}/P1-papers.png` });
    await clickBtn(/^Next$/); await wait(300);
    check('P2 support vehicle papers next', /Papers · Support vehicle/.test(await sheetText()));
    await clickBtn(/^Skip/); await wait(300);
    const pb = await sheetText();
    check('P3 bike: only insurance + PUC', /Papers · Bike/.test(pb) && /Insurance/.test(pb) && /PUC/.test(pb) && !/Road tax/.test(pb), pb.slice(0, 200));
    await clickBtn(/^Next$/); await wait(300); // bike: nothing typed, but answered
    check('P4 own km type (water tanker) gets the lorry papers', /Papers · Water tanker/.test(await sheetText()) && /Permit/.test(await sheetText()));
    await clickBtn(/^Skip/); await wait(300);
    // --- 1c service questions: rig, support, bike, compressor, tanker; then readings
    check('S1 after all papers: service of the rig vehicle, nothing shown before Yes', /Service · Rig vehicle/.test(await sheetText()) && (await app(() => !document.querySelector('.sv-card'))));
    await pickChip('unsSOn', 'yes'); await wait(150);
    const s2 = await sheetText();
    const ev = await app(() => [0, 1].map((i) => document.querySelector(`input[name="unsSE${i}"]:checked`)?.value));
    check('S2 Yes: lorry every 10,000 km + deck engine every 250 hrs (owner defaults)', /Lorry service \(km\)/.test(s2) && /Deck engine service \(hrs\)/.test(s2) && ev[0] === '10000' && ev[1] === '250', { ev, s2: s2.slice(0, 300) });
    await type('unsSL0', '60000'); await type('unsSL1', '6900');
    await p.screenshot({ path: `${OUT}/S2-service.png` });
    await clickBtn(/^Next$/); await wait(300);
    check('S3 support vehicle service next', /Service · Support vehicle/.test(await sheetText()));
    await pickChip('unsSOn', 'no'); await wait(100);
    await clickBtn(/^Next$/); await wait(300);
    check('S4 bike next', /Service · Bike/.test(await sheetText()));
    await clickBtn(/^Next$/); await wait(300); // not answered = skipped
    const sc = await sheetText();
    check('S5 compressor service next', /Service · Compressor/.test(sc), sc.slice(0, 160));
    await pickChip('unsSOn', 'yes'); await wait(150);
    const sc2 = await sheetText();
    check('S5b compressor: air filter 250 + oil 500 + separator 1000 hrs (owner 1A, 20 Dec 2026)', /Air filter \(hrs\)/.test(sc2) && /Oil \+ oil filter \(hrs\)/.test(sc2) && /Separator \(hrs\)/.test(sc2) && (await app(() => document.querySelector('input[name="unsSE0"]:checked')?.value)) === '250', sc2.slice(0, 300));
    await clickBtn(/Another service/); await wait(100);
    await type('unsSNew', 'Hydraulic oil');
    await clickBtn(/^Add service$/); await wait(150);
    check('S6 "+ Another service" adds a fourth card', (await app(() => document.querySelectorAll('.sv-card').length)) === 4 && /Hydraulic oil \(hrs\)/.test(await sheetText()));
    await clickBtn(/^Next$/); await wait(300);
    check('S7 water tanker service', /Service · Water tanker/.test(await sheetText()));
    await clickBtn(/^Skip/); await wait(300);
    const rq = await sheetText();
    check('S8 how often to ask readings, "Every month" picked', /How often should we ask for meter readings/.test(rq) && (await app(() => document.querySelector('input[name="unsRead"]:checked')?.value)) === 'month', rq.slice(0, 200));
    await clickBtn(/^Next$/); await wait(300);
    // --- 1e (owner only): value, then loan
    const vq = await sheetText();
    check('M1 value question: owner only, one box per vehicle', /What did you pay for each vehicle/.test(vq) && /Only you \(owner\) see this/.test(vq) && (await app(() => document.querySelectorAll('input[id^="unsMV"]').length)) === 5, vq.slice(0, 200));
    await type('unsMV0', '4200000');
    await clickBtn(/^Next$/); await wait(300);
    check('M2 loan question, nothing shown before Yes', /Is there a loan on this rig/.test(await sheetText()) && (await app(() => document.querySelector('.as-loan').hidden)));
    await pickChip('unsLLoanOn', 'yes'); await wait(100);
    await type('unsLAmt', '85000');
    await pickChip('unsLDayC', 'other'); await type('unsLDay', String(new Date().getDate()));
    await pickChip('unsLBankC', 'SBI');
    await p.screenshot({ path: `${OUT}/M2-loan.png` });
    await clickBtn(/^Next$/); await wait(300);
    const asset = await app(() => (window.boreBillApp.loadFromStorage('borebill_assets', []) || [])[0] || null);
    check('M3 saved in the owner-only list: ₹42,00,000 + loan ₹85,000 SBI', asset?.values && Object.values(asset.values)[0]?.price === 4200000 && asset.loan?.amount === 85000 && asset.loan.bank === 'SBI', asset);
    const end = await sheetText();
    const left = await app(() => Object.fromEntries([...document.querySelectorAll('.un-left .nr-row')].map((r) => [r.querySelector('b, strong')?.textContent.trim(), r.querySelector('small')?.textContent.trim()])));
    check('B9 end: ready + one row for each vehicle with what is still to add', /is ready/.test(end) && /hour meter/.test(left['Rig vehicle']) && /hour meter/.test(left.Compressor) && /number/.test(left.Bike) && /number/.test(left['Water tanker']), left);
    check('B9b support vehicle filled, its number not listed', !/number/.test(left['Support vehicle'] || ''), left);
    const pics = await app(() => [...document.querySelectorAll('.un-left .nr-pic, .un-next .nr-pic')].map((x) => !!x.querySelector('svg, img')));
    check('B9c every row has its picture', pics.length > 5 && pics.every(Boolean), pics);
    check('B9d "What happens now": FC from today, services, EMI every month, readings every month', /What happens now/i.test(end) && /FC, Rig vehicle/.test(end) && /From today/.test(end) && /Lorry service, Rig vehicle/.test(end) && /Loan EMI ₹85,000/.test(end) && /Km and hours/.test(end) && /Every month/.test(end) && /You see it on the bell/.test(end), end.slice(0, 900));
    check('S9 skipped service listed (bike, tanker); answered ones (rig, support, compressor) not', /service/.test(left.Bike) && /service/.test(left['Water tanker']) && !/service/.test(left['Rig vehicle']) && !/service/.test(left['Support vehicle']) && !/service/.test(left.Compressor), left);
    const svRig = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'rig')?.service || null);
    check('S10 rig service saved (last 60,000 km / 6,900 hrs)', svRig?.on && svRig.items[0].last?.at === 60000 && svRig.items[1].last?.at === 6900 && svRig.items[1].every === 250, svRig);
    const comp = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'compressor')?.service || null);
    check('S11 compressor: air filter, oil, separator + own Hydraulic oil by hrs', comp?.on && comp.items.length === 4 && comp.items.map((x) => x.key).slice(0, 3).join() === 'air,oil,separator' && comp.items[3].label === 'Hydraulic oil' && comp.items[3].meter === 'hrs', comp);
    check('P5 skipped papers listed; answered ones (rig, bike) not', /paper dates/.test(left['Support vehicle']) && /paper dates/.test(left['Water tanker']) && !/paper dates/.test(left['Rig vehicle']) && !/paper dates/.test(left.Bike), left);
    const rigRec = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'rig') || null);
    check('P6 rig papers saved', JSON.stringify(rigRec.papers || []).includes(FC_DATE), rigRec.papers);
    await p.screenshot({ path: `${OUT}/B9-end.png` });
    await app(() => [...document.querySelectorAll('.un-left .nr-row')].find((r) => /^Rig vehicle/.test(r.textContent.trim())).click()); await wait(300);
    check('B10 a tap on the row asks only that vehicle', /Rig vehicle/.test(await sheetText()) && /Question 1 of 1/.test(await sheetText()) && (await val('unsRigNo')) === 'TN45AB 1234', (await sheetText()).slice(0, 120));
    await type('unsRigHrs', '7140');
    await clickBtn(/^Next$/); await wait(300);
    // then back on the last page by itself
    
    const end2 = await sheetText();
    check('B11 the rig hour meter is no longer listed', /is ready/.test(end2) && !(await app(() => [...document.querySelectorAll('.un-left .nr-row')].some((r) => /^Rig vehicle/.test(r.textContent.trim())))), end2.slice(0, 300));
    await pickChip('unsRemind', '3days');
    await clickBtn(/^Done$/); await wait(400);
    check('B12 Done closes the set-up', !(await app(() => !!document.querySelector('.tt-overlay'))));
});

await step('P papers due', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    const pc = await app(() => { const c = document.getElementById('paperDueCard'); return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ') : ''; });
    check('P7 Bills card: FC within 15 days', /1 paper needs attention/.test(pc) && /FC · Rig vehicle — 9 days left/.test(pc), pc);
    await p.screenshot({ path: `${OUT}/P7-card.png` });
    await app(() => [...document.querySelectorAll('#paperDueCard button')].find((b) => /Open papers/.test(b.textContent)).click()); await wait(400);
    const pl = await sheetText();
    check('P8a one paper: "2 papers" sub, not "1 papers"', !/\b1 papers\b/.test(pl));
    check('P8 Papers due: FC under "Within 15 days", insurance under Later', /Within 15 days\s*1/.test(pl) && /Later\s*1/.test(pl) && pl.indexOf('FC (fitness)') < pl.indexOf('Insurance'), pl.slice(0, 300));
    await p.screenshot({ path: `${OUT}/P8-due.png` });
    await app((ts) => [...eval(ts).querySelectorAll('.pp-row')].find((r) => /FC/.test(r.textContent)).querySelector('.pp-renew').click(), top); await wait(400);
    const rn = await sheetText();
    check('P9 Renewed: +1 year chosen, Expenses tick ON', /FC \(fitness\) renewed/.test(rn) && /\+1 year/.test(rn) && (await app(() => document.getElementById('ppExp')?.checked)) === true, rn.slice(0, 200));
    await type('ppAmt', '4500');
    await p.screenshot({ path: `${OUT}/P9-renew.png` });
    await clickBtn(/^Save$/); await wait(400);
    const cash = await app(() => (window.boreBillApp.loadFromStorage('borebill_cash', []) || []));
    const exp = (cash || []).find((e) => e.category === 'vehicle_papers');
    check('P10 ₹4,500 in Expenses as "Vehicle papers"', exp && exp.amount === 4500 && /FC \(fitness\) · Rig vehicle/.test(exp.note), exp || cash?.length);
    const fcNow = await app(() => ((window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'rig')?.papers || []).find((x) => x.key === 'fc'));
    check('P11 FC +1 year from the old date, old date in history', fcNow && fcNow.till > fcNow.history?.[0]?.till && fcNow.history[0].amount === 4500, fcNow);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    const pc2 = await app(() => { const c = document.getElementById('paperDueCard'); return c && !c.hidden ? c.textContent : ''; });
    check('P12 card gone after renewing', pc2 === '', pc2);
});

await step('M EMI card', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    const ec = await app(() => { const c = document.getElementById('emiCard'); return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ') : ''; });
    check('M4 Bills card: "EMI due today" SBI ₹85,000', /EMI due today/.test(ec) && /SBI/.test(ec) && /85,000/.test(ec), ec);
    const line = await app(() => { const b = document.getElementById('remindersBox'); const l = document.getElementById('remindersLine'); return b && !b.hidden && l ? l.textContent : ''; });
    await app(() => document.getElementById('remindersLine')?.click()); await wait(600);
    const rb = await app(() => { const sh = [...document.querySelectorAll('.tt-sheet')].pop(); const shown = [...(sh?.querySelectorAll('.nt-todo .nr-row') || [])].map((r) => r.innerText.replace(/\s+/g, ' ')); return { title: sh?.querySelector('h2')?.textContent, shown }; });
    check('M4b Bills line "N reminders" opens Notifications with the EMI row', /\d+ reminders?/.test(line) && rb.title === 'Notifications' && rb.shown.some((t) => /^Loan EMI.*85,000.*SBI.*Today/.test(t)), { line, rb });
    await p.screenshot({ path: `${OUT}/M4b-reminders.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(400);
    await app(() => [...document.querySelectorAll('#emiCard button')].find((b) => /Paid/.test(b.textContent)).click()); await wait(400);
    check('M5 EMI paid: amount filled, Expenses tick ON', (await val('emiAmt')) === '85,000' && (await app(() => document.getElementById('emiExp')?.checked)) === true);
    await p.screenshot({ path: `${OUT}/M5-emi.png` });
    await clickBtn(/^Save$/); await wait(400);
    const cash = await app(() => (window.boreBillApp.loadFromStorage('borebill_cash', []) || []));
    check('M6 ₹85,000 in Expenses as "Loan EMI"', cash.some((e) => e.category === 'loan_emi' && e.amount === 85000), cash.length);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    check('M7 card gone after Paid', await app(() => document.getElementById('emiCard').hidden));
});

await step('S service due', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    const sc = await app(() => { const c = document.getElementById('serviceDueCard'); return c && !c.hidden ? c.textContent.replace(/\s+/g, ' ') : ''; });
    check('S12 Bills card: deck engine 10 hrs left (7,140 now, due 7,150)', /1 service due/.test(sc) && /Deck engine service · Rig vehicle — in 10 hrs/.test(sc), sc);
    const rc = await app(() => { const c = document.getElementById('readingsCard'); return c && !c.hidden; });
    check('S13 no readings card today (just read)', !rc);
    await p.screenshot({ path: `${OUT}/S12-card.png` });
    await app(() => [...document.querySelectorAll('#serviceDueCard button')].find((b) => /Open service/.test(b.textContent)).click()); await wait(400);
    const sl = await sheetText();
    check('S14 Service list: deck engine first', /Service/.test(sl) && sl.indexOf('Deck engine service') > -1 && sl.indexOf('Deck engine service') < sl.indexOf('Lorry service'), sl.slice(0, 400));
    await app((ts) => [...eval(ts).querySelectorAll('.pp-row')].find((r) => /Deck engine/.test(r.textContent)).querySelector('.pp-renew').click(), top); await wait(400);
    check('S15 Service done: reading filled with the meter now, Expenses tick ON', (await val('svAt')) === '7140' && (await app(() => document.getElementById('svExp')?.checked)) === true && /Next deck engine service at 7,390 hrs/.test(await sheetText()), await sheetText());
    await type('svAt', '7150'); await pickChip('svDone', 'Engine oil'); await type('svAmt', '3800');
    await p.screenshot({ path: `${OUT}/S15-done.png` });
    await clickBtn(/^Save$/); await wait(400);
    const cash = await app(() => (window.boreBillApp.loadFromStorage('borebill_cash', []) || []));
    const exp = (cash || []).find((e) => e.category === 'vehicle_service');
    check('S16 ₹3,800 in Expenses as "Vehicle service"', exp && exp.amount === 3800 && /Deck engine service · Rig vehicle/.test(exp.note) && /Engine oil/.test(exp.note), exp || cash?.length);
    const rig = await app(() => (window.boreBillApp.loadFromStorage('borebill_vehicles', []) || []).find((v) => v.type === 'rig'));
    const deck = rig.service.items.find((x) => x.key === 'deck');
    check('S17 last = 7,150, history kept, hour meter moved up', deck.last.at === 7150 && deck.history[0].amount === 3800 && rig.hrs.now === 7150, { deck, hrs: rig.hrs });
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
    const sc2 = await app(() => { const c = document.getElementById('serviceDueCard'); return c && !c.hidden ? c.textContent : ''; });
    check('S18 card gone after the service', sc2 === '', sc2);
});

await step('C reminder', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    check('C1 "In 3 days": no card today', (await card()) === '');
    // three days later
    await app(() => { const RealDate = Date; const t = new RealDate('2030-01-01T09:00:00').getTime(); window.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [t])); } static now() { return t; } }; });
    await app(() => window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'))); await wait(300);
    const c = await card();
    check('C2 later: "Finish rig set-up · 8 left" (bike no., compressor hrs, tanker no. + km, support + tanker papers, bike + tanker service)', /Finish rig set-up · 8 left/.test(c) && /\+5 more/.test(c), c);
    await p.screenshot({ path: `${OUT}/C2-finish.png` });
    await app(() => [...document.querySelectorAll('#unitSetupCard button')].find((b) => /Continue/.test(b.textContent)).click()); await wait(400);
    const t = await sheetText();
    check('C3 Continue asks only what is left (7 questions)', /Question 1 of 7/.test(t) && /Bike/.test(t), t.slice(0, 120));
    // phone back button (TWA = browser history back)
    const url0 = await app(() => location.href);
    await clickBtn(/^Skip/); await wait(300);
    check('C4 Skip → question 2', /Question 2 of 7/.test(await sheetText()));
    await app(() => history.back()); await wait(400);
    check('C5 phone back = Back: question 1 again', /Question 1 of 7/.test(await sheetText()) && /Bike/.test(await sheetText()), (await sheetText()).slice(0, 80));
    await app(() => history.back()); await wait(400);
    check('C6 phone back on question 1 closes the set-up, app stays', !(await app(() => !!document.querySelector('.tt-overlay'))) && (await app(() => location.href)) === url0);
});

await step('D Menu → Vehicles', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand')); await wait(400);
    const tile = await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Rigs & vehicles/.test(b.textContent))?.textContent.replace(/\s+/g, ' '));
    check('D1 Menu tile "Rigs & vehicles" with the count', /Rigs & vehicles\s*1 rig · 5 vehicles/.test(tile || ''), tile);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((b) => /Rigs & vehicles/.test(b.textContent)).click()); await wait(400);
    const l0 = await app(() => ({ cards: [...document.querySelectorAll('.un-rigcard')].map((c) => c.textContent.replace(/\s+/g, ' ').trim()), art: document.querySelectorAll('.un-rigcard .un-rc-ic.is-3d svg').length, vehRows: document.querySelectorAll('.tt-overlay .tt-item').length }));
    check('D1b first a clean rig list: "Rig 1" card (3D truck), no vehicles yet', l0.cards.length === 1 && /^Rig 1/.test(l0.cards[0]) && l0.art === 1 && l0.vehRows === 0, l0);
    await app(() => document.querySelector('.un-rigcard').click()); await wait(400);
    const s = await sheetText();
    check('D2 list shows all five with numbers and readings', /TN45AB 1234/.test(s) && /62,300 km/.test(s) && /7,150 hrs/.test(s) && /Water tanker/.test(s) && /own type/.test(s), s.slice(0, 400));
    await p.screenshot({ path: `${OUT}/D2-list.png` });
    await clickBtn(/Add vehicle \/ machine/); await wait(400);
    const chipsNow = await app(() => [...document.querySelectorAll('input[name="unTypenew"]')].map((i) => i.value));
    check('D3 Add offers the own type again; no generator (owner, 13 Dec)', chipsNow.includes('c_water_tanker') && chipsNow.includes('compressor') && !chipsNow.includes('generator'), chipsNow);
    check('D3b the rig has its lorry: no second one, the form starts on Support (owner, 23 Dec 2026)', !chipsNow.includes('rig') && await app(() => document.querySelector('input[name="unTypenew"]:checked').value === 'support'), chipsNow);
    await p.screenshot({ path: `${OUT}/D3b-add.png` });
    await pickChip('unTypenew', 'compressor'); await wait(100);
    check('D4 compressor shows hours, not km', await app(() => !document.getElementById('unHrsnew').closest('.tt-field').hidden && document.getElementById('unKmnew').closest('.tt-field').hidden));
    await app(() => document.querySelector('.tt-overlay:last-of-type .tt-head-save')?.click()); await wait(400);
    check('D5 saved: back on the list', /Rigs & vehicles/.test(await sheetText()) && (await app(() => document.querySelectorAll('.tt-overlay').length)) === 1);
    await app(() => history.back()); await wait(400);
    check('D6a phone back from the rig goes to the rig list', (await app(() => document.querySelectorAll('.un-rigcard').length)) === 1 && (await app(() => document.querySelectorAll('.tt-overlay').length)) === 1);
    await app(() => history.back()); await wait(400);
    check('D6 phone back closes the Vehicles list', (await app(() => document.querySelectorAll('.tt-overlay').length)) === 0);
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});

await step('E nothing on the bill', async () => {
    const html = await app(() => document.getElementById('billPaper')?.textContent || document.body.textContent);
    check('E1 the rig number is not on the bill paper', !/TN45AB 1234/.test(await app(() => [...document.querySelectorAll('.bill-paper, #billPaper, .pdf-a4-export-sheet')].map((e) => e.textContent).join(' '))));
});

await finish();
