// Attendance & wages (Menu → Staff → Mark today) in a real phone-sized browser.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   npm run e2e:attendance                               (in another)
// A phone without the cloud (owner): only active workers on the day list, one-tap marks that stay
// after a reload, "All present" never undoes a mark, holiday for all, balances, advance + wages
// (out of cash in hand), inactive workers with money still open, 320 px.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, typeInto, step, freshCompany, finish, openTile, topSheet: sheetText, closeSheets } = await startHarness('attendance');

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const TODAY = ymd(new Date());
const YESTERDAY = ymd(new Date(Date.now() - 86400000));
const clickText = (t) => app((t) => {
    const sh = [...document.querySelectorAll('.tt-sheet')].pop(); // the popup on top
    const b = sh && [...sh.querySelectorAll('button, label')].find((x) => x.offsetParent !== null && x.textContent.trim() === t);
    if (!b) return false;
    b.click();
    return true;
}, t);
const pick = (name, value) => app((name, value) => {
    const r = document.querySelector(`input[name="${name}"][value="${value}"]`);
    if (!r) return false;
    r.checked = true;
    r.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}, name, value);
const checked = (name) => app((name) => document.querySelector(`input[name="${name}"]:checked`)?.value || '', name);
const sumNote = () => app(() => document.querySelector('.at-sum .ca-note')?.textContent || '');
/** Menu → Staff → "Mark today". Returns what the Staff tile and the page say. */
async function openAttendancePage() {
    const tile = await openTile('Staff');
    await clickText('Mark today');
    await wait(400);
    const sub = await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.querySelector('.tt-head')?.innerText.replace(/\s+/g, ' ') || '');
    return `${tile} | ${sub}`;
}

await freshCompany();
await app(() => {
    const w = (id, name, code, type, perDay, extra = {}) => ({ id, name, code, type, status: 'active', rigId: null, wages: [{ from: '2026-01-01', perDay }], createdAt: '2026-11-01T00:00:00Z', ...extra });
    window.boreBillApp.saveToStorage('borebill_workers', [
        w('w1', 'Kumar', 'OP-001', 'operator', 900),
        w('w2', 'Ravi', 'HP-001', 'helper', 600, { payCycle: 'weekly' }),
        w('w3', 'Old Muthu', 'LB-001', 'labour', 500, { status: 'left' })
    ]);
    // The inactive worker still has one unpaid day from before.
    window.boreBillApp.saveToStorage('borebill_attendance', [{ id: 'att_w3_2026-11-02', workerId: 'w3', workerName: 'Old Muthu · LB-001', date: '2026-11-02', status: 'present', rigId: null }]);
});

await step('T1 Menu → Staff → Mark today; the day list has only active workers', async () => {
    const row = await openAttendancePage();
    const names = await app(() => [...document.querySelectorAll('.at-row .at-name strong')].map((x) => x.textContent));
    check('T1 Menu → Staff → Mark today; the day list has only active workers', /^Staff Today not marked \| Attendance & wages Today not marked · 2 working/.test(row) && names.join('|') === 'Kumar · OP-001|Ravi · HP-001', { row, names });
});

await step('T2 one tap marks present / half day; wages for the day add up', async () => {
    await pick('at_w1', 'present');
    await wait(150);
    await pick('at_w2', 'half');
    await wait(150);
    const note = await sumNote();
    const wages = await app(() => document.querySelectorAll('.at-sum .tt-stats strong')[1]?.textContent);
    check('T2 one tap marks present / half day; wages for the day add up', /1 present · 1 half day · 0 absent/.test(note) && wages === '₹1,200', { note, wages });
});

await step('T3 marks stay after a reload; "All present" does not undo a half day', async () => {
    await closeSheets();
    await p.reload({ waitUntil: 'networkidle0' });
    await wait(800);
    await openAttendancePage();
    const before = [await checked('at_w1'), await checked('at_w2')];
    await clickText('All present');
    await wait(150);
    const after = [await checked('at_w1'), await checked('at_w2')];
    check('T3 marks stay after a reload; "All present" does not undo a half day', before.join() === 'present,half' && after.join() === 'present,half', { before, after });
});

await step('T4 yesterday: holiday for all; next day stops at today', async () => {
    await app(() => document.querySelector('.at-date .at-step')?.click());
    await wait(150);
    const day = await app(() => document.getElementById('atDate')?.value);
    await clickText('Holiday for all');
    await wait(150);
    const marks = [await checked('at_w1'), await checked('at_w2')];
    await app(() => document.querySelectorAll('.at-date .at-step')[1]?.click());
    await wait(150);
    const back = await app(() => ({ v: document.getElementById('atDate')?.value, nextOff: document.querySelectorAll('.at-date .at-step')[1]?.disabled }));
    check('T4 yesterday: holiday for all; next day stops at today', day === YESTERDAY && marks.join() === 'holiday,holiday' && back.v === TODAY && back.nextOff, { day, marks, back });
});

await step('T5 wages: what to pay; advance and wages leave the cash; then settled', async () => {
    await pick('atTab', 'wages');
    await wait(150);
    const pills = await app(() => [...document.querySelectorAll('.tt-sheet .tt-item .tt-pill')].map((x) => x.textContent));
    await app(() => [...document.querySelectorAll('.tt-sheet .tt-row')].find((r) => r.textContent.includes('Kumar'))?.click());
    await wait(150);
    await clickText('Give advance');
    await typeInto('atAmtw1advance', '500');
    await app(() => document.querySelector('.at-save').click());
    await wait(150);
    const owe1 = await app(() => document.querySelector('.at-bal')?.textContent);
    await clickText('Pay wages');
    const prefill = await app(() => document.getElementById('atAmtw1wage')?.value);
    await app(() => document.querySelector('.at-save').click());
    await wait(150);
    const owe2 = await app(() => document.querySelector('.at-bal')?.textContent);
    await p.screenshot({ path: `${OUT}/attendance-wages.png` });
    check('T5 wages: what to pay; advance and wages leave the cash; then settled',
        pills.includes('Pay ₹900') && pills.includes('Pay ₹300') && /You owe Kumar ₹400/.test(owe1 || '') && prefill === '400' && owe2 === 'All settled',
        { pills, owe1, prefill, owe2 });
});

await step('T6 an inactive worker with money still open is listed', async () => {
    const txt = await sheetText();
    check('T6 an inactive worker with money still open is listed', /Inactive, money still open/i.test(txt) && /Old Muthu/.test(txt), txt.slice(-300));
});

await step('T7 Expenses: the advance and wages count as Staff today', async () => {
    await closeSheets();
    await openTile('Expenses');
    const wages = await app(() => [...document.querySelectorAll('.ex-mini > div')].map((d) => d.innerText.replace(/\s+/g, ' ').trim())[1] || '');
    const txt = await app(() => document.getElementById('tab-expenses').innerText);
    check('T7 Expenses: Staff ₹900 and "Advance to Kumar" in Today', wages === 'Staff ₹900' && /Advance to Kumar/.test(txt), { wages, txt: txt.slice(0, 400) });
});

await step('T8 Staff → Ravi → Details: pay cycle in the form, "Make inactive"; inactive leaves the day list', async () => {
    await openTile('Staff');
    await app(() => [...document.querySelectorAll('.sf-person')].find((r) => r.textContent.includes('Ravi'))?.click());
    await wait(300);
    await clickText('Details'); await wait(300);
    await clickText('Edit'); await wait(300);
    const hasCycle = await app(() => !!document.querySelector('input[name^="sfCycle"][value="weekly"]:checked'));
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(300);
    const ok = await clickText('Make inactive');
    await wait(150);
    await closeSheets();
    await openAttendancePage();
    const names = await app(() => [...document.querySelectorAll('.at-row .at-name strong')].map((x) => x.textContent));
    check('T8 Staff → Ravi → Details: pay cycle in the form, "Make inactive"; inactive leaves the day list', hasCycle && ok && names.join('|') === 'Kumar · OP-001', { hasCycle, ok, names });
});

await step('T9 phone width: nothing sticks out at 320 px', async () => {
    await p.setViewport({ width: 320, height: 700, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
    await wait(300);
    const fits = await app(() => { const s = [...document.querySelectorAll('.tt-body')].pop(); return document.documentElement.scrollWidth <= window.innerWidth + 1 && (!s || s.scrollWidth <= s.clientWidth + 1); });
    await p.screenshot({ path: `${OUT}/attendance-320.png` });
    check('T9 phone width: nothing sticks out at 320 px', fits);
});

await finish();
