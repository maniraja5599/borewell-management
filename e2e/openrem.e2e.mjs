// "Today's reminders" popup when the app opens (owner, 18 Dec 2026: small popup, every reminder,
// once a day — again only for a new reminder — and one popup at a time, before What's new).
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/openrem.e2e.mjs                            (in another)
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('openrem');
const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const veh = (id, type, number, papers) => ({ id, rigId: 'local', type, name: type === 'rig' ? 'Rig vehicle' : 'Support vehicle', number, papers, papersAsked: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' });
const seed = (vs) => app((vs) => { window.boreBillApp.saveToStorage('borebill_vehicles', vs); window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed')); }, vs);
const sheets = () => app(() => [...document.querySelectorAll('.tt-sheet')].filter((s) => s.getClientRects().length).map((s) => ({
    title: s.querySelector('h2')?.textContent || '', sub: s.querySelector('.tt-head p')?.textContent || '', or: s.classList.contains('or-sheet'),
    rows: [...s.querySelectorAll('.or-row')].map((r) => ({ text: r.querySelector('.or-tx')?.innerText.replace(/\s+/g, ' ').trim(), go: r.querySelector('.or-go')?.textContent, red: r.classList.contains('is-red') })),
    all: s.querySelector('.or-all')?.textContent || ''
})));
const reopen = async (ms = 4500) => { await p.reload({ waitUntil: 'networkidle0' }); await wait(ms); };
const closeTop = () => app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click());
const isWhatsNew = (s) => s.some((x) => /what.s new/i.test(x.title));

await freshCompany();
await app(() => localStorage.removeItem('drillrig_open_reminders_off')); // the harness turns it off for every other suite

await step('R1 nothing due: no popup on open', async () => {
    await reopen();
    const s = await sheets();
    check('R1 nothing due: no popup', !s.some((x) => x.or), s);
});

await step('R2 reminder due + update waiting: reminders first, What\'s new waits', async () => {
    await seed([veh('veh_rig', 'rig', 'TN45AB1234', [{ key: 'insurance', till: ymd(-2) }])]);
    await app(() => localStorage.setItem('drillrig_whats_new_seen', '2.80.0'));
    await reopen(4500);
    const s = await sheets();
    const or = s.find((x) => x.or);
    check('R2 "Today\'s reminders" opens by itself', !!or && or.title === "Today's reminders" && /1 reminder/.test(or.sub) && /1 urgent/.test(or.sub), s);
    check('R2b row: paper expired, red, its own button "Open papers"; Open all (1)', or?.rows.length === 1 && /paper/i.test(or.rows[0].text) && or.rows[0].red && or.rows[0].go === 'Open papers' && or.all === 'Open all (1)', or);
    check('R2c only one popup on screen (What\'s new waits)', s.length === 1 && !isWhatsNew(s), s.map((x) => x.title));
    const pr = await popupProblems('R2');
    check('R2d nothing in the popup covers anything else', !pr.length, pr);
    await p.screenshot({ path: `${OUT}/r2_phone.png` });
    await app(() => document.querySelector('.or-later')?.click()); await wait(4500);
    const s2 = await sheets();
    check('R3 after Later: What\'s new comes next', isWhatsNew(s2) && !s2.some((x) => x.or), s2.map((x) => x.title));
    await closeTop(); await wait(300);
});

await step('R4 same day again: no popup', async () => {
    await reopen();
    const s = await sheets();
    check('R4 reopened the same day: no popup', !s.some((x) => x.or), s.map((x) => x.title));
});

await step('R5 a new reminder the same day: popup again, both listed', async () => {
    await seed([veh('veh_rig', 'rig', 'TN45AB1234', [{ key: 'insurance', till: ymd(-2) }]), veh('veh_sup', 'support', 'TN28X5678', [{ key: 'fc', till: ymd(10) }])]);
    await wait(800); // phone storage write
    // Within 30 s of opening it shows at once (cards that come with loading / sync count as "on open"); else on the next open.
    let or = (await sheets()).find((x) => x.or);
    if (!or) { await reopen(); or = (await sheets()).find((x) => x.or); }
    check('R5 new reminder → popup again', !!or && /1 reminder/.test(or.sub) && or.rows.length === 1 && /2 papers/.test(or.rows[0].text), or);
    await closeTop(); await wait(300);
    await reopen();
    check('R5b and not again after that today', !(await sheets()).some((x) => x.or));
});

await step('R6 next day: popup again; row button opens Notifications and the card\'s own button', async () => {
    await app(() => { const v = JSON.parse(localStorage.getItem('drillrig_open_reminders')); v.day = '2000-01-01'; localStorage.setItem('drillrig_open_reminders', JSON.stringify(v)); });
    await reopen();
    const or = (await sheets()).find((x) => x.or);
    check('R6 a new day → popup again', !!or, or);
    await app(() => document.querySelector('.or-row')?.click()); await wait(900);
    const s = await sheets();
    check('R6b row → Notifications page + Papers opened from the card', s.some((x) => x.title === 'Notifications') && s.length >= 2 && !s.some((x) => x.or), s.map((x) => x.title));
    for (let i = 0; i < 3; i++) { await closeTop(); await wait(250); }
});

await step('R7 computer size: same popup, centred and clear', async () => {
    await app(() => localStorage.removeItem('drillrig_open_reminders'));
    await p.setViewport({ width: 1440, height: 900 });
    await reopen();
    const or = (await sheets()).find((x) => x.or);
    check('R7 popup on a computer', !!or, or);
    const pr = await popupProblems('R7');
    check('R7b nothing in the popup covers anything else', !pr.length, pr);
    await p.screenshot({ path: `${OUT}/r7_desktop.png` });
});

await step('R8 one-line cards (Stock low, Work details) show what they say, not just "Reminder"', async () => {
    await closeTop(); await wait(300);
    await p.setViewport({ width: 411, height: 860, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await reopen(4500);
    for (let i = 0; i < 3; i++) { await closeTop(); await wait(200); }
    await app(() => {
        localStorage.removeItem('drillrig_open_reminders');
        // the same markup stockHub.js / workEntry.js build: icon, .sh-bc-tx, .sh-bc-go, the card is the button
        let c = document.getElementById('workDueCard');
        if (!c) { c = document.createElement('button'); c.id = 'workDueCard'; document.body.append(c); }
        c.className = 'sh-billcard';
        c.innerHTML = '<span aria-hidden="true">🛠️</span><span class="sh-bc-tx">6 bills need work details</span><span class="sh-bc-go">Fill ›</span>';
        c.hidden = false;
    });
    // popup held back while the test card goes in, then let go (the 30 s "on open" window still runs)
    await app(() => localStorage.setItem('drillrig_open_reminders_off', '1'));
    await reopen(0);
    await app(() => {
        localStorage.removeItem('drillrig_open_reminders_off');
        const c = document.getElementById('workDueCard') || Object.assign(document.createElement('button'), { id: 'workDueCard' });
        if (!c.isConnected) document.body.append(c);
        c.className = 'sh-billcard';
        c.innerHTML = '<span aria-hidden="true">🛠️</span><span class="sh-bc-tx">6 bills need work details</span><span class="sh-bc-go">Fill ›</span>';
        c.hidden = false;
        window.dispatchEvent(new CustomEvent('drillrig:reminders-changed'));
    });
    await wait(4500);
    const or = (await sheets()).find((x) => x.or);
    const work = or?.rows.find((r) => /work details/.test(r.text || ''));
    check('R8 row says "6 bills need work details" with "Fill"; no row just "Reminder"', !!work && /^6 bills need work details/.test(work.text) && work.go === 'Fill' && !or.rows.some((r) => /^Reminder( NEW)?$/.test(r.text || '')), or);
    await p.screenshot({ path: `${OUT}/r8_rows.png` });
    await app(() => document.querySelector('.or-all')?.click()); await wait(900);
    const nt = await app(() => {
        const sh = [...document.querySelectorAll('.tt-sheet')].find((x) => x.querySelector('h2')?.textContent === 'Notifications');
        if (!sh) return null;
        const rows = [...sh.querySelectorAll('.rm-list > *')].filter((r) => r.getClientRects().length && r.offsetHeight > 0);
        const rects = rows.map((r) => r.getBoundingClientRect());
        const overlap = rects.some((a, i) => rects.some((b, j) => j > i && a.bottom > b.top + 1 && b.bottom > a.top + 1));
        // nothing inside a row sits on another thing (NEW tag vs the "Fill ›" chip)
        const inner = rows.some((r) => { const k = [...r.querySelectorAll(':scope > *')].map((x) => x.getBoundingClientRect()).filter((x) => x.width); return k.some((a, i) => k.some((b, j) => j > i && a.right > b.left + 1 && b.right > a.left + 1 && a.bottom > b.top + 1 && b.bottom > a.top + 1)); });
        const work = rows.find((r) => r.id === 'workDueCard');
        return { n: rows.length, overlap, inner, workH: work?.offsetHeight, others: [...document.querySelectorAll('.tt-sheet')].filter((x) => x.getClientRects().length).length };
    });
    check('R9 Open all → Notifications: rows apart, nothing on top of anything, rows tall enough', !!nt && nt.n >= 2 && !nt.overlap && !nt.inner && nt.workH >= 56 && nt.others === 1, nt);
    await p.screenshot({ path: `${OUT}/r9_open_all.png` });
});

await finish();
