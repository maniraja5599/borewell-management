// Expenses (option C, owner 18 Dec 2026) in a real phone-sized browser.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   npm run e2e:cash                                     (in another)
// Part A: a phone without the cloud (owner): one page per day (Today · date bar, Spent today),
//         eight pictures, the amount keypad (Cash + today already picked), Spares tile + Other's own
//         categories, Diesel = the one diesel form, Wages = pick a staff, a past day, Day book,
//         categories, widths, reload.
// Part B: a manager (role from the cloud, cloud traffic blocked): Company cash with you (cash from
//         the owner + customer cash − spent), Give cash back to owner waits for Received ✓.
// Part C: the owner with rigs: Staff → Company cash with staff → Give; Received ✓ in Expenses.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish } = await startHarness('cash');

const RIG = '00000000-0000-4000-8000-00000000aa01';
const topText = () => app(() => ([...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '').replace(/\s+/g, ' '));
const heroBig = () => app(() => document.querySelector('.ex-hero .ex-big')?.textContent.trim() || '');
const mini = () => app(() => [...document.querySelectorAll('.ex-mini > div')].map((d) => d.innerText.replace(/\s+/g, ' ').trim()));
const clickText = (t) => app((t) => {
    const sh = [...document.querySelectorAll('.tt-sheet')].pop() || document;
    const b = [...sh.querySelectorAll('button, label')].find((x) => x.offsetParent !== null && x.textContent.replace(/\s+/g, ' ').trim() === t);
    if (!b) return false;
    b.click();
    return true;
}, t);
const tile = (k) => app((k) => { const b = document.querySelector(`.ex-tile[data-tile="${k}"]`); if (b) b.click(); return !!b; }, k);
const keys = async (s) => { for (const d of s) await app((d) => [...document.querySelectorAll('.ap-key')].find((x) => x.textContent === d)?.click(), d); };
const padSave = async () => { await app(() => document.querySelector('.ap-save')?.click()); await wait(300); };
const closeTop = () => app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click());
const noSideScroll = () => app(() => {
    const s = [...document.querySelectorAll('.tt-body')].pop();
    return document.documentElement.scrollWidth <= window.innerWidth + 1 && (!s || s.scrollWidth <= s.clientWidth + 1);
});
async function openExpenses() {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false));
    await wait(300);
    const row = await app(() => {
        const r = [...document.querySelectorAll('#rigWorkCard .rw-row')].find((x) => /^\s*Expenses/.test(x.innerText));
        if (!r) return null;
        const t = r.innerText.replace(/\s+/g, ' ');
        r.click();
        return t;
    });
    await wait(400);
    return row;
}

// ---------------------------------------------------------------- Part A: no cloud (owner)
await freshCompany();

await step('A1 Menu → Expenses: Today, Spent today, Diesel / Staff / Other, eight pictures', async () => {
    const row = await openExpenses();
    const t = await topText();
    const tiles = await app(() => [...document.querySelectorAll('.ex-tile')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
    check('A1a Expenses tile and page', row && /Expenses/.test(row) && /^Expenses/.test(t) && /Today · /.test(t) && /Spent today/.test(t) && /so far/.test(t) && (await heroBig()) === '₹0', { row, t: t.slice(0, 200) });
    check('A1b eight pictures in order', tiles.join('|') === '⛽ Diesel|🤝 Staff advance|👷 Wages|🍛 Food|🔧 Service|🚚 Transport|⚙️ Spares|➕ Other', tiles);
    check('A1c no old buttons (Cash received / Hand over / Customer payment)', !/Cash received|Hand over|Customer payment/.test(t), t.slice(0, 600));
});

await step('A2 Food: keypad, Cash and Today already picked, Save', async () => {
    await tile('food'); await wait(300);
    const pad = await topText();
    const on = await app(() => [...document.querySelectorAll('.ap-chip.is-on')].map((c) => c.textContent.trim()));
    const off = await app(() => document.querySelector('.ap-save')?.disabled);
    check('A2a keypad: How much?, Cash on, Today, Save off at ₹0', /^Food/.test(pad) && /How much\?/.test(pad) && on.includes('Cash') && /Today/.test(pad) && off === true, { pad: pad.slice(0, 200), on, off });
    await keys('5'); await keys('00');
    const amt = await app(() => document.querySelector('.ap-amt')?.textContent);
    await keys('⌫'); await keys('0');
    const amt2 = await app(() => document.querySelector('.ap-save')?.textContent.trim());
    await p.screenshot({ path: `${OUT}/cash-pad.png` });
    await padSave();
    const t = await topText();
    check('A2b ₹500 typed, ⌫ works, saved: Spent today ₹500, Food in Today', amt === '₹500' && /Save ₹500/.test(amt2) && (await heroBig()) === '₹500' && /TODAY 1 Food −₹500/i.test(t), { amt, amt2, t: t.slice(0, 500) });
});

await step('A3 Spares has its own picture; Other keeps Bike / Other; UPI, + Note', async () => {
    await tile('other'); await wait(300);
    const cats = await app(() => [...document.querySelectorAll('.ap-cats .ap-chip')].map((c) => c.textContent.trim()));
    await closeTop(); await wait(200);
    await tile('spares'); await wait(300);
    await clickText('UPI'); await clickText('+ Note');
    await typeInto('apNote', 'Hose clip');
    await keys('2000');
    await padSave();
    const t = await topText();
    check('A3 Other offers Bike/Other (not Spares/Food/Service); Spares saved, UPI, note', cats.join('|') === 'Bike|Other' && /Spares .*paid by UPI · Hose clip/.test(t) && (await heroBig()) === '₹2,500', { cats, t: t.slice(0, 600) });
});

await step('A4 Diesel picture opens the one diesel form; totals split Diesel / Other', async () => {
    await tile('diesel'); await wait(400);
    await typeInto('dfLitn', '50');
    await typeInto('dfRaten', '92.5');
    const total = await app(() => document.querySelector('.df-total .sh-total-m strong')?.textContent || '');
    await clickText('+ New');
    await typeInto('dfBunkn', 'IOC Mohanur');
    await app(() => document.querySelector('.df-save').click());
    await wait(400);
    const m = await mini();
    check('A4 50 L × ₹92.50 = ₹4,625; Spent ₹7,125; Diesel ₹4,625, Other ₹2,500', total === '₹4,625' && (await heroBig()) === '₹7,125' && m[0] === 'Diesel ₹4,625' && m[2] === 'Other ₹2,500', { total, m });
    await tile('diesel'); await wait(400);
    const opts = await app(() => [...document.querySelectorAll('.df .sh-chip')].map((o) => o.textContent.trim()));
    await closeTop(); await wait(200);
    check('A4b the next diesel suggests the old bunk name', opts.includes('IOC Mohanur'), opts);
});

await step('A5 Wages and Staff advance ask Who? (no staff yet → Add staff)', async () => {
    await tile('wages'); await wait(400);
    const t = await topText();
    await closeTop(); await wait(200);
    await tile('advance'); await wait(400);
    const t2 = await topText();
    check('A5 Wages / Staff advance → Who? with Add staff', /^Wages Who\?/.test(t) && /Add staff/.test(t) && /^Staff advance Who\?/.test(t2), { t: t.slice(0, 120), t2: t2.slice(0, 120) });
    await closeTop(); await wait(200);
});

await step('A6 Transport (not in the old list) and a date in the past', async () => {
    await tile('transport'); await wait(300);
    await app(() => { const d = document.getElementById('apDate'); d.value = '2026-12-01'; d.dispatchEvent(new Event('change', { bubbles: true })); });
    await wait(100);
    const chip = await app(() => document.querySelector('.ap-date')?.textContent.trim());
    await keys('300');
    await padSave();
    const t = await topText();
    check('A6 Transport ₹300 on 1 Dec saved; the page moves to that day', /1 Dec/.test(chip) && /Spent on 1 Dec 2026 ₹300/.test(t) && /Transport −₹300/.test(t), { chip, t: t.slice(0, 700) });
});

await step('A7 owner adds a category; Other offers it', async () => {
    await app(() => document.querySelector('.tt-sheet details.tt-fold')?.setAttribute('open', ''));
    await typeInto('caCatNew', 'Tea');
    await app(() => [...document.querySelectorAll('.tt-fold .tt-btn')].find((b) => b.textContent.trim() === 'Add')?.click());
    await wait(200);
    await tile('other'); await wait(300);
    const cats = await app(() => [...document.querySelectorAll('.ap-cats .ap-chip')].map((c) => c.textContent.trim()));
    await closeTop(); await wait(200);
    check('A7 Tea is offered under Other', cats.includes('Tea'), cats);
});

await step('A8 phone width: nothing sticks out at 390 px and 320 px (page and keypad)', async () => {
    const at390 = await noSideScroll();
    await p.setViewport({ width: 320, height: 700, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    await wait(300);
    const at320 = await noSideScroll();
    await p.screenshot({ path: `${OUT}/cash-320.png` });
    await tile('food'); await wait(300);
    const pad320 = await noSideScroll();
    const keysFit = await app(() => [...document.querySelectorAll('.ap-key')].every((k) => k.getBoundingClientRect().right <= window.innerWidth));
    await p.screenshot({ path: `${OUT}/cash-pad-320.png` });
    await closeTop(); await wait(200);
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    check('A8 phone width: nothing sticks out', at390 && at320 && pad320 && keysFit, { at390, at320, pad320, keysFit });
});

await step('A9 menu line shows the month\'s spending; everything is still there after a reload', async () => {
    await closeTop(); await wait(200);
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    const row = await openExpenses();
    const n = await app(() => document.querySelectorAll('.tt-sheet .tt-list .tt-item').length);
    check('A9 "Spent in Dec ₹7,425", back on today with its 3 entries', /Spent in Dec ₹7,425/.test(row || '') && n === 3, { row, n });
    await closeTop();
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
    await tile('food'); await wait(300);
    await keys('1200');
    await padSave();
    const t = await topText();
    await p.screenshot({ path: `${OUT}/cash-manager.png` });
    check('B1 ₹20,000 + ₹7,000 − ₹1,200 = ₹25,800 with you; the line explains it', (await heroBig()) === '₹25,800' && /Company cash with you/.test(t) && /Got ₹20,000 from owner · from customers ₹7,000 · spent ₹1,200 · gave back ₹0/.test(t), t.slice(0, 400));
});

await step('B2 manager: no Office place, no Received list, no categories', async () => {
    const t = await topText();
    const office = await app(() => !!document.querySelector('input[name="caPlace"][value="office"]'));
    const cats = await app(() => !!document.querySelector('.tt-sheet details.tt-fold'));
    check('B2 manager view is simple', !office && !cats && !/Waiting for "Received/i.test(t) && !/Spent in/.test(t), { office, cats });
});

await step('B3 Give cash back to owner: waits for Received ✓ (still counted with you)', async () => {
    await clickText('Give cash back to owner'); await wait(300);
    const pad = await topText();
    const paid = await app(() => document.querySelectorAll('.ap-chip').length);
    await keys('2000');
    await padSave();
    const t = await topText();
    check('B3 no Cash/UPI on the give-back pad; ₹2,000 waiting; still ₹25,800', /^Give cash back/.test(pad) && paid === 2 && /₹2,000 given back, waiting/.test(t) && (await heroBig()) === '₹25,800', { paid, t: t.slice(0, 500) });
    await closeTop();
});

// ---------------------------------------------------------------- Part C: the owner with rigs
await step('C1 owner: Staff shows Company cash with staff; Give adds cash to Ravi', async () => {
    await asRole('owner', 'u-own', 'Mani');
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile, #rigWorkCard .rw-row')].find((x) => /^\s*Staff/.test(x.innerText))?.click()); await wait(500);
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

await step('C2 owner ticks Received ✓ in Expenses: Ravi\'s cash goes down', async () => {
    await openExpenses();
    const t = await topText();
    await clickText('Received ✓'); await wait(300);
    await closeTop(); await wait(200);
    await app(() => [...document.querySelectorAll('#menuTiles .menu-tile, #rigWorkCard .rw-row')].find((x) => /^\s*Staff/.test(x.innerText))?.click()); await wait(500);
    const row = await app(() => [...document.querySelectorAll('.sf-cash-row')].find((r) => /Ravi/.test(r.innerText))?.innerText.replace(/\s+/g, ' ') || '');
    check('C2 waiting list in Expenses; after Received ✓ Ravi has ₹28,800', /Waiting for "Received ✓"/i.test(t) && /₹28,800/.test(row) && !/given back/.test(row), { row, t: t.slice(0, 500) });
    await closeTop();
});

// ---------------------------------------------------------------- Part D: one page per day (owner 20 Dec 2026)
await step('D1 Everyone shows "by Ravi"; tapping Ravi shows only his lines', async () => {
    await openExpenses();
    const chips = await app(() => [...document.querySelectorAll('input[name="caWho"]')].map((i) => i.closest('label')?.textContent.trim()));
    const t = await topText();
    await clickText('Ravi'); await wait(300);
    const t2 = await topText();
    const on = await app(() => document.querySelector('input[name="caWho"]:checked')?.closest('label')?.textContent.trim());
    check('D1 chips Everyone / Me / Ravi / Kumar (customer cash); Ravi\'s Food ₹1,200 "by Ravi" under Everyone; Ravi\'s day alone',
        chips.join('|') === 'Everyone|Me|Ravi|Kumar' && /Food by Ravi −₹1,200/.test(t) && on === 'Ravi' && /Food/.test(t2), { chips, on, t: t.slice(0, 700), t2: t2.slice(0, 500) });
});

await step('D2 Day book for Ravi: start + got − spent = cash in hand tonight', async () => {
    await clickText('Day book'); await wait(300);
    const r = await app(() => [...document.querySelectorAll('.tt-sheet .ex-bk-r')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    await p.screenshot({ path: `${OUT}/cash-daybook.png` });
    const pick = (re) => r.find((x) => re.test(x)) || '';
    check('D2 start ₹27,000, got ₹5,000, spent ₹3,200, tonight ₹28,800', /₹27,000$/.test(pick(/^Cash at start/)) && /\+ ₹5,000$/.test(pick(/^\+ Got/)) && /− ₹3,200$/.test(pick(/^− Spent/)) && /₹28,800$/.test(pick(/^Cash in hand tonight/)), r);
    await clickText('Spent'); await wait(200);
    await clickText('Everyone'); await wait(200);
});

await step('D3 Staff advance: pick Kumar → the one money form → in Expenses AND in Kumar\'s account', async () => {
    await app((RIG) => {
        const a = window.boreBillApp;
        const list = a.loadFromStorage('borebill_workers') || [];
        list.push({ id: 'wkr_kumar', name: 'Kumar', type: 'helper', code: 'W1', phone: '9876543210', rigId: RIG, status: 'active', joinedOn: '2026-12-01', wages: [{ from: '2026-12-01', perDay: 900 }], createdAt: '2026-12-01T08:00:00Z' });
        a.saveToStorage('borebill_workers', list);
    }, RIG);
    await tile('advance'); await wait(400);
    const names = await app(() => [...document.querySelectorAll('.smp-p strong')].map((x) => x.textContent.trim()));
    await app(() => [...document.querySelectorAll('.smp-p')].find((b) => /Kumar/.test(b.innerText))?.click()); await wait(300);
    await app(() => { const i = document.querySelector('.tt-sheet input[id^="atAmt"]'); i.value = '1500'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.tt-form .tt-btn.is-pri')].pop()?.click()); await wait(500);
    const t = await topText();
    const saved = await app(() => (window.boreBillApp.loadFromStorage('borebill_cash') || []).find((e) => e.type === 'advance' && e.workerId === 'wkr_kumar'));
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-list .tt-item')].find((x) => /Advance to Kumar/.test(x.innerText))?.querySelector('.tt-row')?.click()); await wait(300);
    await clickText('Open account'); await wait(500);
    const acc = await topText();
    check('D3 Kumar picked, ₹1,500 advance in today\'s list (Kumar\'s account) and on his page',
        names.includes('Kumar') && saved?.amount === 1500 && /Kumar's account/.test(t) && /−₹1,500/.test(t) && /^Kumar/.test(acc) && /₹1,500/.test(acc), { names, saved: !!saved, t: t.slice(0, 700), acc: acc.slice(0, 300) });
    await closeTop(); await wait(200);
    await closeTop(); await wait(200);
});

await step('D4 Home: Cash in hand · now with Me and Ravi; tap Ravi opens his Expenses', async () => {
    await app(() => window.boreBillApp.switchTab('tab-home')); await wait(400);
    const rows = await app(() => [...document.querySelectorAll('#tab-home .hm-cash-r')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
    const top = await app(() => document.querySelector('#tab-home .hm-cash-top')?.innerText.replace(/\s+/g, ' ') || '');
    await p.screenshot({ path: `${OUT}/cash-home.png` });
    await app(() => [...document.querySelectorAll('#tab-home .hm-cash-r')].find((x) => /Ravi/.test(x.innerText))?.click()); await wait(500);
    const on = await app(() => document.querySelector('input[name="caWho"]:checked')?.closest('label')?.textContent.trim());
    check('D4 home card rows Me (owner) + Ravi ₹28,800; tap opens Expenses on Ravi', /Cash in hand · now/i.test(top) && rows.some((r) => /Me \(owner\)/.test(r)) && rows.some((r) => /Ravi ₹28,800/.test(r)) && on === 'Ravi', { top, rows, on });
    await closeTop();
});

await finish();
