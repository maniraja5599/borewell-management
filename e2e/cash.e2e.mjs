// Expenses in the bottom bar (owner 24 Dec 2026: amount, then the picture) in a real phone-sized browser.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   npm run e2e:cash                                     (in another)
// Part A: a phone without the cloud (owner): the page (date bar, Spent today), Add expense: amount → picture = saved and
//         ready for the next one, picture first, UPI + note, Undo, Diesel = the one diesel form, Staff = Who?, a past
//         day, More: search, a new name with its picture, "Is this a person?", Expense names, widths, reload.
// Part B: a manager (role from the cloud, cloud traffic blocked): Cash with you, Change instead of Undo, their own new
//         name, Give cash back to owner waits for Received ✓.
// Part C: the owner with rigs: Staff → Company cash with staff → Give; Received ✓ in Expenses.
// Part D: Everyone / one person, Day book, money to staff, Home.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish, openTile, popupProblems, closeSheets } = await startHarness('cash');

const RIG = '00000000-0000-4000-8000-00000000aa01';
const flat = (s) => s.replace(/\s+/g, ' ');
const pageText = async () => flat(await app(() => document.getElementById('tab-expenses')?.innerText || ''));
const topText = async () => flat(await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || ''));
const big = () => app(() => [...document.querySelectorAll('.ex-hero .ex-big')].map((x) => x.textContent.trim()));
const mini = () => app(() => [...document.querySelectorAll('.ex-mini > div')].map((d) => d.innerText.replace(/\s+/g, ' ').trim()));
const clickText = (t) => app((t) => {
    const sh = [...document.querySelectorAll('.tt-sheet')].pop() || document.querySelector('.tab-panel.active');
    const b = [...sh.querySelectorAll('button, label')].find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, ' ').trim() === t);
    if (!b) return false;
    b.click();
    return true;
}, t);
/** Add expense: a picture by its name, the keys, the green line on top. */
const pic = async (label) => { const ok = await app((l) => { const b = [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.ex-t')].find((x) => x.textContent.trim() === l || x.dataset.pic === l); b?.click(); return !!b; }, label); await wait(520); return ok; };
const keys = async (s) => { for (const k of s.split(' ')) { const ks = k === '⌫' || k === '00' ? [k] : [...k]; for (const one of ks) await app((one) => [...document.querySelectorAll('.ap-key')].find((b) => b.textContent.trim() === one)?.click(), one); } await wait(60); };
const line = () => app(() => document.querySelector('.is-exadd .ex-line-top')?.innerText.replace(/\s+/g, ' ').trim() || '');
const openAdd = async () => { await app(() => document.querySelector('.ex-add').click()); await wait(350); };
const padSave = async () => { await app(() => document.querySelector('.ap-save')?.click()); await wait(300); };
const closeTop = async () => { await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(200); };
const cash = () => app(() => window.boreBillApp.loadFromStorage('borebill_cash') || []);
const noSideScroll = () => app(() => {
    const s = [...document.querySelectorAll('.tt-body')].pop();
    return document.documentElement.scrollWidth <= window.innerWidth + 1 && (!s || s.scrollWidth <= s.clientWidth + 1);
});
const openExpenses = async () => { await closeSheets(); await app(() => document.querySelector('.b-nav-item[data-tab="tab-expenses"]').click()); await wait(400); };

// ---------------------------------------------------------------- Part A: no cloud (owner)
await freshCompany();

await step('A1 bottom bar → Expenses: today, spent, the month; Add expense', async () => {
    await openExpenses();
    const t = await pageText();
    const on = await app(() => document.querySelector('.b-nav-item.active')?.dataset.tab);
    check('A1 the page: Today, Spent today ₹0, the month so far, Day book, Add expense; its button is lit', on === 'tab-expenses' && /Today · /.test(t) && /Spent today ₹0 0 entries/.test(t) && /so far ₹0 Day book ›/.test(t) && /Tap Add expense/.test(t) && /Add expense$/.test(t), { on, t });
    const hit = await app(() => { const b = document.querySelector('.ex-add').getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); const f = document.querySelector('.b-nav-fab .b-nav-icon').getBoundingClientRect(); return { ok: !!e.closest('.ex-add'), gap: Math.round(f.top - b.bottom) }; });
    check('A1b Add expense can be tapped and is not on the New Bill button', hit.ok && hit.gap >= 0, hit);
});

await step('A2 amount, then the picture = saved; the panel is ready for the next one', async () => {
    await openAdd();
    const tiles = await app(() => [...document.querySelectorAll('.is-exadd .ex-t')].map((b) => b.innerText.trim()));
    check('A2a three rows of five: the usual ones, then Diesel, Staff, More', tiles.join('|') === 'Food|Tea|Water|Puncture|Transport|Spares|Service|Petrol|Toll|Welding|Hydraulic oil|Bata|Diesel|Staff|More', tiles);
    await keys('5 00 ⌫ 0');
    const amt = await app(() => document.querySelector('.ex-amt').textContent);
    await p.screenshot({ path: `${OUT}/cash-pad.png` });
    await pic('Food');
    const l = await line();
    const after = await app(() => document.querySelector('.ex-amt').textContent);
    check('A2b ₹500 → Food ₹500 saved, Undo, the amount is empty again, the panel is still open', amt === '₹500' && /^Food ₹500 saved Undo$/.test(l) && after === '₹0' && (await big())[0] === '₹500', { amt, l, after, big: await big() });
    await keys('120'); await app(() => { const b = [...document.querySelectorAll('.is-exadd .ex-t')].find((x) => x.textContent.trim() === 'Tea'); b.click(); b.click(); }); await wait(520);
    check('A2c a double tap is one entry', (await cash()).filter((e) => e.category === 'tea').length === 1, (await cash()).length);
    await clickText('Undo'); await wait(200);
    check('A2d Undo takes it back', !(await cash()).some((e) => e.category === 'tea') && (await big())[0] === '₹500', await cash());
    const pr = await popupProblems('add'); check('A2e nothing lies on top of anything', !pr.length, pr);
});

await step('A3 picture first, then amount, UPI, note, Save', async () => {
    await pic('Spares');
    const save0 = await app(() => ({ t: document.querySelector('.ex-done').textContent.trim(), off: document.querySelector('.ex-done').disabled }));
    await clickText('UPI');
    const swap = () => app(() => { const see = (q) => { const x = document.querySelector(q); return Boolean(x && x.getClientRects().length && getComputedStyle(x).visibility === 'visible'); }; return { note: see('#exNote'), same: see('.ex-same'), key: Math.round(document.querySelector('.is-exadd .ap-key').getBoundingClientRect().top) }; });
    const before = await swap(); await keys('1'); const with1 = await swap();
    check('A3n no amount: no note box; the first digit opens it, and the keys do not move', !before.note && with1.note && !with1.same && before.key === with1.key, { before, with1 });
    const how = await app(() => ({ box: [...document.querySelectorAll('.ex-how button')].map((b) => b.textContent.trim()).join('|'), pics: document.querySelectorAll('.ex-how button > :first-child, .is-exadd .ap-date > :first-child').length, rowFirst: document.querySelector('.ex-how').getBoundingClientRect().bottom <= document.querySelector('.ex-amt').getBoundingClientRect().top }));
    check('A3h Cash and UPI in one box, each with a picture, the date too; the amount is under them', how.box === 'Cash|UPI' && how.pics === 3 && how.rowFirst, how);
    // Real Android, 25 Dec 2026: the cursor stayed in the note, so the first number key opened the phone's keyboard again.
    const inNote = async (then) => { await app(() => document.getElementById('exNote').focus()); await then(); return app(() => document.activeElement.id === 'exNote'); };
    const finger = await inNote(() => app(() => document.querySelector('.is-exadd .ap-key').dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true, cancelable: true }))));
    const typed = await app(() => document.querySelector('.ex-top strong').textContent); await keys('⌫');
    const enter = await inNote(() => p.keyboard.press('Enter'));
    check('A3k a number key takes the cursor out of the note; Enter closes the keyboard and saves nothing', !finger && typed === '₹11' && !enter && !(await cash()).some((e) => e.category === 'spares'), { finger, typed, enter });
    await keys('⌫ 2000'); await typeInto('exNote', 'Hose clip');
    const say = await app(() => document.querySelector('.ex-top small').textContent);
    await clickText('Save ₹2,000'); await wait(520);
    const e = (await cash()).find((x) => x.category === 'spares');
    check('A3 Save is off at ₹0; Spares ₹2,000 by UPI with the note; back to Cash for the next', save0.off && /^Save ₹0$/.test(save0.t) && /^Spares/.test(say) && e?.amount === 2000 && e.paidBy === 'upi' && e.note === 'Hose clip' && await app(() => document.querySelector('[data-how="cash"]').classList.contains('is-on')), { save0, say, e });
    await keys('90'); await clickText('Done'); await wait(200);
    check('A3b Done with an amount and no picture asks first, nothing is lost', /Tap what the ₹90 was for/.test(await topText()) && await app(() => !!document.querySelector('.is-exadd')), await topText());
    await keys('⌫ ⌫');
});

await step('A4 Diesel, More opens the one diesel form; totals split Diesel / Other', async () => {
    await pic('Diesel');
    await app(() => document.querySelector('.ex-dmore').click()); await wait(350);
    await typeInto('dfLitn', '50');
    await typeInto('dfRaten', '92.5');
    const total = await app(() => document.querySelector('.df .by-foot strong')?.textContent || '');
    await clickText('+ New');
    await typeInto('dfBunkn', 'IOC Mohanur');
    await app(() => document.querySelector('.df-save').click());
    await wait(500);
    const l = await line(); const m = await mini();
    check('A4 50 L × ₹92.50 = ₹4,625; Spent ₹7,125; Diesel ₹4,625, Other ₹2,500', total === '₹4,625' && /₹4,625 saved Undo$/.test(l) && (await big())[0] === '₹7,125' && m[0] === 'Diesel ₹4,625' && m[2] === 'Other ₹2,500', { total, l, m, big: await big() });
    await pic('Diesel');
    const opts = await app(() => [...document.querySelectorAll('.ex-bunks .ex-ch')].map((o) => o.textContent.trim()));
    check('A4b the next diesel suggests the old bunk name', opts.includes('IOC Mohanur'), opts);
    await app(() => document.querySelector('.ex-other').click()); await wait(100);
});

const dz = () => app(() => ({ amt: document.querySelector('.ex-amt').textContent, lit: document.querySelector('[data-f=lit] b').textContent, rate: document.querySelector('[data-f=rate] b').textContent, tip: document.querySelector('.ex-tip').textContent, on: document.querySelector('.is-exadd').classList.contains('is-diesel'), save: document.querySelector('.ex-done').innerText.trim(), off: document.querySelector('.ex-done').disabled }));
const tapF = (k) => app((k) => document.querySelector(`.ex-f[data-f=${k}]`).click(), k);
await step('A4c diesel on the same page: the amount stays, litres and rate follow each other', async () => {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await keys('3000'); await pic('Diesel'); await wait(600);
    const a = await dz();
    check('A4c1 ₹3,000 is still there; the litres come from the rate of last time', a.on && a.amt === '₹3,000' && a.lit === '32.43' && a.rate === '₹92.50' && /Save diesel, ₹3,000/.test(a.save) && !a.off, a);
    await p.screenshot({ path: `${OUT}/diesel-same-page.png` });
    await keys('32'); await wait(150);
    const mid = await dz(); await wait(400);
    const lit = await app(() => document.querySelector('[data-f=rate]').classList.contains('is-hit')); await wait(700);
    const b = await dz();
    check('A4c2 type 32 litres: the rate changes by itself, lights up, amount stays', mid.rate === '₹92.50' && lit && b.rate === '₹93.75' && b.lit === '32' && b.amt === '₹3,000', { mid, lit, b });
    await keys('⌫ ⌫'); await keys('20'); await wait(1000);
    const c = await dz();
    check('A4c3 20 litres for ₹3,000: asks if the litres are right', c.rate === '₹150.00' && /₹57.50 more for a litre than last time/.test(c.tip), c);
    await tapF('rate'); await keys('92'); await keys('.'); await keys('5'); await wait(1000);
    const d = await dz();
    check('A4c4 type the rate (the 00 key is the point): the litres change', d.rate === '₹92.5' && d.lit === '32.43' && d.amt === '₹3,000', d);
    await app(() => document.querySelector('.ex-other').click()); await wait(80);
    const back = await app(() => ({ amt: document.querySelector('.ex-amt').textContent, grid: getComputedStyle(document.querySelector('.is-exadd .ex-grid')).display, key: document.querySelectorAll('.is-exadd .ap-key')[9].textContent }));
    check('A4c5 Other picture: the pictures are back, ₹3,000 too', back.amt === '₹3,000' && back.grid === 'grid' && back.key === '00', back);
    await clickText('UPI'); await pic('Diesel'); await wait(600);
    await app(() => document.querySelector('.ex-dmore').click()); await wait(350);
    const f = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { lit: s.querySelector('[id^=dfLit]').value, rate: s.querySelector('[id^=dfRate]').value, pay: s.querySelector('.by-sum strong').textContent, how: [...s.querySelectorAll('.sh-chip.is-dark, .pk-b.is-on')].map((x) => x.textContent.trim()) }; });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.by-chip')].find((b) => /Discount/.test(b.textContent)).click()); await wait(150);
    await typeInto('dfDiscn', '1.5');
    const g = await app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return { lit: s.querySelector('[id^=dfLit]').value, pay: s.querySelector('.by-sum strong').textContent }; });
    check('A4c6 More: the full form has everything; a discount changes the litres, never the ₹3,000', f.lit === '32.43' && f.rate === '92.50' && f.pay === '₹3,000' && f.how.includes('UPI') && f.how.includes('IOC Mohanur') && g.lit === '32.97' && g.pay === '₹3,000', { f, g });
    await closeTop();
    await keys('32'); await wait(700);
    const pr = await popupProblems('diesel'); check('A4c7 nothing lies on top of anything', !pr.length && await noSideScroll(), pr);
    await app(() => { const b = document.querySelector('.ex-done'); b.click(); b.click(); }); await wait(500);
    const all = await cash(); const e = all[0];
    check('A4c8 saved once, exactly ₹3,000, 32 L, UPI; the panel is still open for the next one', all.filter((x) => x.type === 'diesel').length === 2 && e.amount === 3000 && e.litres === 32 && e.rate === 93.75 && e.paidBy === 'upi' && !(await dz()).on, { e, n: all.length });
    await clickText('Undo'); await wait(200);
    check('A4c9 Undo takes the diesel back', (await cash()).filter((x) => x.type === 'diesel').length === 1);
    await pic('Diesel'); await tapF('lit'); await keys('10'); await wait(1100);
    const n = await dz();
    check('A4c10 no amount typed: litres × rate gives it', n.amt === '₹925' && n.lit === '10' && n.rate === '₹92.50', n);
    await app(() => document.querySelector('.ex-sum').click()); await keys('500'); await wait(1100);
    const h = await dz();
    check('A4c11 then an amount by hand: it stays and the rate follows the litres typed', h.amt === '₹500' && h.lit === '10' && h.rate === '₹50.00', h);
    await app(() => document.querySelector('.ex-other').click()); await keys('⌫ ⌫ ⌫');
    await clickText('Cash');
});

await step('A5a money for staff: amount, UPI, date and note go along, and stay when Wages or another person is tapped', async () => {
    await app(() => { const a = window.boreBillApp; a.saveToStorage('borebill_workers', ['Kumar', 'Selvam'].map((name, i) => ({ id: `w${i}`, code: `W0${i + 1}`, name, role: 'helper', status: 'active', rigId: null, wageType: 'day', rate: 700, createdAt: '2026-12-01T06:00:00Z' }))); });
    await keys('1500'); await clickText('UPI'); await app(() => { document.getElementById('exNote').value = 'Bus fare'; });
    await pic('Staff');
    const who = (n) => app((n) => [...document.querySelectorAll('.smp-p')].find((b) => b.textContent.includes(n)).click(), n);
    const now = () => app(() => { const s = [...document.querySelectorAll('.tt-sheet')].pop(); return [s.querySelector('[id^=atAmt]')?.value, s.querySelector('[id^=atPaid], [name^=atPaid]:checked')?.value, s.querySelector('[id^=atNote]')?.value].join('|'); });
    await who('Kumar'); await wait(100); const a = await now();
    await app(() => { const i = document.querySelector('.tt-sheet [id^=atAmt]'); i.value = '1800'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await clickText('Wages'); await wait(100); await who('Selvam'); await wait(100); const b = await now();
    check('A5a kept', a === '1500|upi|Bus fare' && b === '1800|upi|Bus fare', { a, b });
    await closeTop(); await keys('⌫ ⌫ ⌫ ⌫'); await clickText('Cash');
    await app(() => { document.getElementById('exNote').value = ''; window.boreBillApp.saveToStorage('borebill_workers', []); });
});

await step('A5 Staff asks Who? (no staff yet → Add staff), Advance or Wages', async () => {
    await pic('Staff');
    const t = await topText();
    await closeTop();
    check('A5 Money to staff: Advance / Wages, Who?, Add staff', /Money to staff/.test(t) && /Advance/.test(t) && /Wages/.test(t) && /Add staff/.test(t), t.slice(0, 200));
});

await step('A6 a date in the past stays for the next ones; the page goes to that day', async () => {
    await app(() => { const d = document.getElementById('exDate'); d.value = '2026-12-01'; d.dispatchEvent(new Event('change', { bubbles: true })); });
    await wait(100);
    const chip = await app(() => document.querySelector('.ap-date')?.textContent.trim());
    await keys('300'); await pic('Transport');
    await keys('80'); await pic('Water');
    await closeTop();
    const t = await pageText();
    check('A6 Transport ₹300 and Water ₹80 on 1 Dec', /1 Dec/.test(chip) && /Spent on 1 Dec 2026 ₹380 2 entries/.test(t) && /Transport −₹300/.test(t) && /Water −₹80/.test(t), { chip, t });
});

await step('A7 More: search, a new name with its picture, a person', async () => {
    await openExpenses(); await app(() => [...document.querySelectorAll('.ex-date .tt-icon-btn')].pop().disabled || window.boreBillApp.openExpenses()); await wait(300);
    await openAdd(); await keys('700'); await pic('More');
    const t = await topText();
    check('A7a all names in groups', ['FOOD', 'RIG', 'COMPRESSOR', 'SUPPORT VEHICLE AND TRAVEL', 'BORE SITE', 'STAFF AND OFFICE'].every((g) => t.toUpperCase().includes(g)), t.slice(0, 300));
    check('A7a2 what is used most is on top, once', /You use these most/i.test(t) && await app(() => { const k = [...document.querySelectorAll('.is-names .ex-names [data-name]')].map((b) => b.dataset.name); return new Set(k).size === k.length && ['food', 'spares', 'water', 'transport'].includes(k[0]); }), t.slice(0, 200));
    const pr = await popupProblems('names'); check('A7b nothing lies on top of anything', !pr.length, pr);
    await p.focus('#exName'); await p.keyboard.type('saap'); await wait(150);
    const found = await app(() => [...document.querySelectorAll('.is-names .ex-grid:first-child .ex-t')].map((b) => b.textContent.trim()));
    check('A7c "saap" finds Food', found[0] === 'Food', found);
    const type = async (s) => { await app((s) => { const i = document.getElementById('exName'); i.value = s; i.dispatchEvent(new Event('input', { bubbles: true })); }, s); await wait(150); };
    await type('Driver advance');
    check('A7d a staff word: "Is this a person?"', /Is this a person\?/.test(await topText()) && /No, keep it as an expense/.test(await topText()), await topText());
    await type('weldng');
    check('A7e one wrong letter: Welding is offered', (await app(() => document.querySelector('.is-names .ex-names .ex-t')?.textContent.trim())) === 'Welding');
    await type('Zumba <b>x</b>');
    const fresh = await topText();
    await pic('x-rope');
    await p.screenshot({ path: `${OUT}/cash-newname.png` });
    await app(() => [...document.querySelectorAll('.is-names .ex-wide')].find((b) => /^Save/.test(b.textContent.trim())).click()); await wait(520);
    const e = (await cash()).find((x) => /Zumba/.test(x.categoryLabel || ''));
    const list = await app(() => JSON.parse(JSON.stringify(window.boreBillApp.brand.expenseCategories || [])));
    check('A7f new name: no picture yet → tap one → saved with the ₹700, and kept in the company list; typed text stays text', /No picture yet/.test(fresh) && e?.amount === 700 && e.ic === 'x-rope' && list.some((c) => /Zumba/.test(c.label) && c.ic === 'x-rope') && await app(() => !document.querySelector('.ex-t b, .ex-line-top b, .ex-top b')), { e, list });
    await closeTop();
    const row = await app(() => { const r = [...document.querySelectorAll('#tab-expenses .tt-item')].find((x) => /Zumba/.test(x.innerText)); return { svg: !!r?.querySelector('.ex-pic svg'), t: r?.innerText }; });
    check('A7g its picture shows in the day list', row.svg, row);
});

await step('A8 Expense names: rename, another picture, take off', async () => {
    await clickText('Expense names'); await wait(300);
    const rows = () => app(() => [...document.querySelectorAll('.ex-nr')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
    const r0 = await rows();
    await app(() => [...document.querySelectorAll('.ex-nr')].find((r) => /Zumba/.test(r.innerText)).querySelector('button').click()); await wait(300);
    await typeInto('exNameEdit', 'Food'); await app(() => [...document.querySelectorAll('.tt-head-save')].pop().click()); await wait(200);
    const twice = await topText();
    await typeInto('exNameEdit', 'Rope work'); await app(() => [...document.querySelectorAll('.tt-head-save')].pop().click()); await wait(300);
    const r1 = await rows();
    await app(() => [...document.querySelectorAll('.ex-nr')].find((r) => /Transport/.test(r.innerText)).querySelector('button').click()); await wait(300);
    await clickText('Take it off the list'); await wait(300);
    const r2 = await rows();
    check('A8 used names with how often; Food twice is refused; renamed; Transport off the list', r0.some((r) => /^Food 1 time this month/.test(r)) && /already there/.test(twice) && r1.some((r) => /^Rope work/.test(r)) && !r2.some((r) => /Transport/.test(r)), { r0, twice: twice.slice(0, 120), r1, r2 });
    await closeTop();
    check('A8b the saved entry keeps the name it was saved with', (await cash()).some((e) => /Zumba/.test(e.categoryLabel || '')) && (await cash()).some((e) => e.category === 'transport'));
    await openAdd();
    const tiles = await app(() => [...document.querySelectorAll('.is-exadd .ex-t')].map((b) => b.innerText.trim()));
    check('A8c Add expense: no Transport, Rope work is there', !tiles.includes('Transport') && tiles.includes('Rope work'), tiles);
    await closeTop();
});

await step('A9 change a saved line: another name and amount', async () => {
    await app(() => [...document.querySelectorAll('#tab-expenses .tt-item')].find((x) => /^\s*Food/.test(x.innerText)).querySelector('.tt-ra-edit, .tt-row').click()); await wait(300);
    await app(() => document.querySelector('.ex-what').click()); await wait(300);
    await pic('Tea');
    const amtId = await app(() => document.querySelector('#tab-expenses input[id^="caAmt"]').id);
    await typeInto(amtId, '450');
    await app(() => [...document.querySelectorAll('#tab-expenses .tt-form .tt-btn')].find((b) => /Save/.test(b.textContent)).click()); await wait(400);
    const e = (await cash()).filter((x) => x.category === 'tea');
    check('A9 Food ₹500 became Tea ₹450, still one entry', e.length === 1 && e[0].amount === 450 && !(await cash()).some((x) => x.category === 'food'), await cash());
});

await step('A10 widths and short phones: nothing sticks out, every key is on the screen', async () => {
    await wait(4500); // the "saved" message of the step before takes a row under the title while it shows
    for (const [w, h] of [[320, 640], [360, 640], [375, 667], [390, 664], [412, 780], [411, 891], [430, 932]]) {
        await p.setViewport({ width: w, height: h, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(300);
        const page = await noSideScroll();
        await openAdd();
        const pad = await noSideScroll();
        const fit = await app(() => { const f = document.querySelector('.ex-foot').getBoundingClientRect(); return [...document.querySelectorAll('.ap-key')].every((k) => { const r = k.getBoundingClientRect(); return r.right <= window.innerWidth && r.bottom <= f.top + 1; }) && f.bottom <= window.innerHeight + 1; });
        const size = await app(() => [innerWidth, innerHeight, Math.round([...document.querySelectorAll('.ap-key')].pop().getBoundingClientRect().bottom - document.querySelector('.ex-foot').getBoundingClientRect().top), !!document.querySelector('.is-exadd .is-saved')].join());
        if (w < 370) await p.screenshot({ path: `${OUT}/cash-pad-${w}.png` });
        await closeTop();
        check(`A10 ${w} x ${h}`, page && pad && fit, { page, pad, fit, size });
    }
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(200);
});

await step('A11 Menu tile shows the month; everything is still there after a reload', async () => {
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    const row = await openTile('Expenses');
    const n = await app(() => document.querySelectorAll('#tab-expenses .tt-list .tt-item').length);
    check('A11 "Spent in Dec ₹8,155" and today with 4 entries', /Spent in Dec ₹8,155/.test(row || '') && n === 4, { row, n });
});

// ---------------------------------------------------------------- Part B: a manager
const asRole = (role, userId, userName) => app((role, userId, userName, RIG) => {
    const rig = { id: RIG, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false };
    localStorage.setItem('drillrig_access_v1', JSON.stringify({
        userId, userName, companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {},
        rigs: [rig], companies: [], invites: [], currentRigId: rig.id, updatedAt: Date.now()
    }));
}, role, userId, userName, RIG);

await step('B1 manager: Company cash with you = from owner + customer cash − spent', async () => {
    await asRole('manager', 'u-mgr', 'Ravi');
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    await app((RIG) => {
        const a = window.boreBillApp;
        const bill = (id, no, total, payments) => ({
            id, billNo: no, billDate: '2026-11-20', createdAt: '2026-11-20T10:00:00Z', custName: `Customer ${no}`, rigId: RIG,
            snapshot: { docType: 'INVOICE', grandTotal: total, totalDepth: 400 }, payments
        });
        a.history = [
            bill('b1', 'SM-101', 50000, [{ id: 'p1', date: '2026-11-20', amount: 7000, mode: 'Cash', by: { id: 'u-mgr', name: 'Ravi' } },
                { id: 'p2', date: '2026-11-20', amount: 3000, mode: 'UPI', by: { id: 'u-mgr', name: 'Ravi' } }]),
            bill('b2', 'SM-102', 20000, [{ id: 'p3', date: '2026-11-21', amount: 20000, mode: 'Cash', by: { id: 'u-other', name: 'Kumar' } }]),
            ...a.history
        ];
        a.saveToStorage('borebill_history', a.history);
        const cash = JSON.parse(localStorage.getItem('borebill_cash') || '[]');
        cash.unshift({ id: 'cash_in_1', type: 'in', from: 'owner', amount: 20000, date: '2026-12-02', holderId: 'u-mgr', holderName: 'Ravi', rigId: RIG, createdAt: '2026-12-02T08:00:00Z' });
        a.saveToStorage('borebill_cash', cash);
    }, RIG);
    await openExpenses();
    await openAdd(); await keys('1100'); await pic('Food');
    const l = await line();
    await clickText('Change'); await wait(150); await keys('⌫ ⌫ ⌫ 200'); await clickText('Save ₹1,200'); await wait(520);
    check('B1a staff: Change (only the owner deletes), and it is the same entry', /^Food ₹1,100 saved Change$/.test(l) && (await cash()).filter((e) => e.holderId === 'u-mgr' && e.category === 'food').map((e) => e.amount).join() === '1200', { l, e: await cash() });
    await closeTop();
    const t = await pageText();
    await p.screenshot({ path: `${OUT}/cash-manager.png` });
    check('B1 ₹20,000 + ₹7,000 − ₹1,200 = ₹25,800 with you; the line explains it', (await big())[1] === '₹25,800' && /Cash with you/.test(t) && /Got ₹20,000 from owner · from customers ₹7,000 · spent ₹1,200 · gave back ₹0/.test(t), t.slice(0, 400));
});

await step('B2 manager: no Office place, no Received list, no list of names', async () => {
    const t = await pageText();
    const office = await app(() => !!document.querySelector('#caPlacePick, input[name="caPlace"]'));
    const cats = await app(() => !!document.querySelector('.ex-namesline'));
    check('B2 manager view is simple', !office && !cats && !/Waiting for "Received/i.test(t) && !/so far/.test(t), { office, cats });
});

await step('B2b a new name from a manager: used at once, in the entry, not in the company list', async () => {
    await openAdd(); await keys('100'); await pic('More');
    await app(() => { const i = document.getElementById('exName'); i.value = 'Sand bags'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(150);
    await app(() => [...document.querySelectorAll('.is-names .ex-wide')].find((b) => /^Save/.test(b.textContent.trim())).click()); await wait(520);
    const e = (await cash()).find((x) => x.categoryLabel === 'Sand bags');
    check('B2b Sand bags ₹100 is saved for Ravi', e?.amount === 100 && e.holderId === 'u-mgr' && !(await app(() => (window.boreBillApp.brand.expenseCategories || []).some((c) => c.label === 'Sand bags'))), e);
    await app(() => { const a = window.boreBillApp; a.saveToStorage('borebill_cash', a.loadFromStorage('borebill_cash').filter((x) => x.categoryLabel !== 'Sand bags')); });
    await closeTop();
});

await step('B3 Give cash back to owner: waits for Received ✓ (still counted with you)', async () => {
    await clickText('Give cash back to owner'); await wait(300);
    const pad = await topText();
    const paid = await app(() => document.querySelectorAll('.ap-chip').length);
    await keys('2000');
    await padSave();
    const t = await pageText();
    check('B3 no Cash/UPI on the give-back pad; ₹2,000 waiting; still ₹25,800', /^Give cash back/.test(pad) && paid === 2 && /₹2,000 given back, waiting/.test(t) && (await big())[1] === '₹25,800', { paid, t: t.slice(0, 500) });
    await closeTop();
});

// ---------------------------------------------------------------- Part C: the owner with rigs
await step('C1 owner: Staff shows Company cash with staff; Give adds cash to Ravi', async () => {
    await asRole('owner', 'u-own', 'Mani');
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    await openTile('Staff');
    const t = await topText();
    const row = await app(() => [...document.querySelectorAll('.sf-cash-row')].map((r) => r.innerText.replace(/\s+/g, ' ')).join(' | '));
    check('C1a Ravi ₹25,800 with a "given back, tick it" note', /Company cash with staff/i.test(t) && /Ravi .*₹2,000 given back.*₹25,800/.test(row), { row, t: t.slice(0, 600) });
    await app(() => [...document.querySelectorAll('.sf-cash-row')].find((r) => /Ravi/.test(r.innerText))?.querySelector('.sf-give-one')?.click()); await wait(300);
    const pad = await topText();
    await keys('5000');
    await padSave();
    await wait(300);
    const row2 = await app(() => [...document.querySelectorAll('.sf-cash-row')].find((r) => /Ravi/.test(r.innerText))?.innerText.replace(/\s+/g, ' ') || '');
    await p.screenshot({ path: `${OUT}/cash-staff.png` });
    check('C1b Give cash to Ravi ₹5,000 → ₹30,800', /^Give cash to Ravi/.test(pad) && /₹30,800/.test(row2), { pad: pad.slice(0, 80), row2 });
    await closeTop();
});

await step('C1r one rig and Office: the rig on top is a drop-down, not buttons', async () => {
    await openExpenses();
    const top = await app(() => ({ line: document.querySelector('#caPlacePick')?.innerText.replace(/\s+/g, ' ').trim(), high: Math.round(document.querySelector('#caPlacePick')?.getBoundingClientRect().height), btns: document.querySelectorAll('input[name="caPlace"]').length }));
    await app(() => document.querySelector('#caPlacePick').click()); await wait(300);
    const list = await app(() => [...document.querySelectorAll('.tt-pick strong')].map((x) => x.textContent));
    await app(() => [...document.querySelectorAll('.tt-pick')].find((b) => /Office/.test(b.textContent)).click()); await wait(300);
    const now = await app(() => document.querySelector('#caPlacePick strong').textContent);
    await app(() => document.querySelector('#caPlacePick').click()); await wait(300);
    await app(() => [...document.querySelectorAll('.tt-pick')].find((b) => /Rig 1/.test(b.textContent)).click()); await wait(300);
    check('C1r Rig 1 ▾ → Rig 1 / Office → Office', /^Rig 1/.test(top.line) && top.high <= 52 && !top.btns && list.join() === 'Rig 1,Office' && now === 'Office', { top, list, now });
});

await step('C2 owner ticks Received ✓ in Expenses: Ravi\'s cash goes down', async () => {
    await openExpenses();
    const t = await pageText();
    await clickText('Received ✓'); await wait(300);
    await closeTop(); await wait(200);
    await openTile('Staff');
    const row = await app(() => [...document.querySelectorAll('.sf-cash-row')].find((r) => /Ravi/.test(r.innerText))?.innerText.replace(/\s+/g, ' ') || '');
    check('C2 waiting list in Expenses; after Received ✓ Ravi has ₹28,800', /Waiting for "Received ✓"/i.test(t) && /₹28,800/.test(row) && !/given back/.test(row), { row, t: t.slice(0, 500) });
    await closeTop();
});

// ---------------------------------------------------------------- Part D: one page per day (owner 20 Dec 2026)
await step('D1 Everyone shows "by Ravi"; tapping Ravi shows only his lines', async () => {
    await openExpenses();
    const chips = await app(() => [...document.querySelectorAll('input[name="caWho"]')].map((i) => i.closest('label')?.textContent.trim()));
    const t = await pageText();
    await clickText('Ravi'); await wait(300);
    const t2 = await pageText();
    const on = await app(() => document.querySelector('input[name="caWho"]:checked')?.closest('label')?.textContent.trim());
    check('D1 chips Everyone / Me / Ravi / Kumar (customer cash); Ravi\'s Food ₹1,200 "by Ravi" under Everyone; Ravi\'s day alone',
        chips.join('|') === 'Everyone|Me|Ravi|Kumar' && /Food [\d:]+ [AP]M · by Ravi −₹1,200/.test(t) && on === 'Ravi' && /Food/.test(t2), { chips, on, t: t.slice(0, 700), t2: t2.slice(0, 500) });
});

await step('D2 Day book for Ravi: start + got − spent = cash in hand tonight', async () => {
    await app(() => document.querySelector('.ex-book').click()); await wait(300);
    const r = await app(() => [...document.querySelectorAll('.tt-sheet .ex-bk-r')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    await p.screenshot({ path: `${OUT}/cash-daybook.png` });
    const pick = (re) => r.find((x) => re.test(x)) || '';
    check('D2 start ₹27,000, got ₹5,000, spent ₹3,200, tonight ₹28,800', /₹27,000$/.test(pick(/^Cash at start/)) && /\+ ₹5,000$/.test(pick(/^\+ Got/)) && /− ₹3,200$/.test(pick(/^− Spent/)) && /₹28,800$/.test(pick(/^Cash in hand tonight/)), r);
    await closeTop();
    await clickText('Everyone'); await wait(200);
});

await step('D3 Staff advance: pick Kumar → the one money form → in Expenses AND in Kumar\'s account', async () => {
    await app((RIG) => {
        const a = window.boreBillApp;
        const list = a.loadFromStorage('borebill_workers') || [];
        list.push({ id: 'wkr_kumar', name: 'Kumar', type: 'helper', code: 'W1', phone: '9876543210', rigId: RIG, status: 'active', joinedOn: '2026-12-01', wages: [{ from: '2026-12-01', perDay: 900 }], createdAt: '2026-12-01T08:00:00Z' });
        a.saveToStorage('borebill_workers', list);
    }, RIG);
    await openAdd(); await keys('1500'); await pic('Staff');
    const names = await app(() => [...document.querySelectorAll('.smp-p strong')].map((x) => x.textContent.trim()));
    await app(() => [...document.querySelectorAll('.smp-p')].find((b) => /Kumar/.test(b.innerText))?.click()); await wait(300);
    const came = await app(() => [...document.querySelectorAll('.tt-sheet input[id^="atAmt"]')].pop().value);
    await app(() => document.querySelector('.at-save').click()); await wait(500);
    const l = await line(); await closeTop();
    const t = await pageText();
    const saved = await app(() => (window.boreBillApp.loadFromStorage('borebill_cash') || []).find((e) => e.type === 'advance' && e.workerId === 'wkr_kumar'));
    await app(() => [...document.querySelectorAll('#tab-expenses .tt-item')].find((x) => /Advance to Kumar/.test(x.innerText))?.querySelector('.tt-row')?.click()); await wait(300);
    await clickText('Open account'); await wait(500);
    const acc = await topText();
    check('D3 Kumar picked, ₹1,500 advance in today\'s list (Kumar\'s account) and on his page',
        names.includes('Kumar') && came === '1500' && /₹1,500 saved/.test(l) && saved?.amount === 1500 && /Kumar's account/.test(t) && /−₹1,500/.test(t) && /^Kumar/.test(acc) && /₹1,500/.test(acc), { names, came, l, saved: !!saved, t: t.slice(0, 700), acc: acc.slice(0, 300) });
    await closeSheets();
});

await step('D4 Home: Cash in hand now with Me and Ravi; tap Ravi opens his Expenses', async () => {
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(400);
    const rows = await app(() => [...document.querySelectorAll('#tab-home .hm-cash-r')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    const top = await app(() => document.querySelector('#tab-home .hm-cash-top')?.innerText.replace(/\s+/g, ' ') || '');
    await p.screenshot({ path: `${OUT}/cash-home.png` });
    await app(() => [...document.querySelectorAll('#tab-home .hm-cash-r')].find((x) => /Ravi/.test(x.innerText))?.click()); await wait(500);
    const on = await app(() => document.querySelector('input[name="caWho"]:checked')?.closest('label')?.textContent.trim());
    check('D4 home card rows Me + Ravi ₹28,800; tap opens Expenses on Ravi', /Cash in hand now/i.test(top) && rows.some((r) => /^Me Me /.test(r)) && rows.some((r) => /Ravi .*₹28,800/.test(r)) && on === 'Ravi', { top, rows, on });
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(400);
    await app(() => document.querySelector('#tab-home .hm-today .hm-pill').click()); await wait(350);
    await keys('60'); await pic('Water'); const l = await line(); await clickText('Done'); await wait(300);
    check('D5 Home → Add expense: saved without leaving Home', /^Water ₹60 saved/.test(l) && await app(() => document.querySelector('.tab-panel.active').id === 'tab-home' && !document.querySelector('.tt-sheet')), l);
});

await finish();
