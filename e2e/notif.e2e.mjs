// Notifications page, new look (owner, 24 Dec 2026, canvas "one page"): Needs your OK, To do rows, Today, phone alerts.
// Many rigs, many papers, 360 to 430 px and a computer. The server is faked.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, rpcStub, popupProblems, messageProblems, closeSheets } = await startHarness('notif');
const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const RIGS = Array.from({ length: 12 }, (_, i) => ({ id: `00000000-0000-4000-8000-0000000000${String(10 + i)}`, name: `Rig ${i + 1}`, bill_prefix: 'AB', is_default: i === 0, active: true, archived: false }));
const now = new Date(); const back = (min) => new Date(Math.max(now.getTime() - min * 60000, new Date(now).setHours(0, 0, 1, 0))).toISOString();
const act = (id, action, min, summary, me = false) => ({ id, kind: 'bill', record_id: summary.rec || 'b1', action, at: back(min), actor_name: 'Moorthy', actor_is_me: me, summary: { billNo: 'AB-171', docType: 'INVOICE', custName: 'Murugan', total: 59500, paid: 0, ...summary } });
let LOG = [];
rpcStub('drillrig_approvals', () => [{ id: 'o1', kind: 'pay_remove', bill: 'b1', ref: 'p1', info: { billNo: 'AB-168', cust: 'Murugan', was: 5000, wasMode: 'cash' }, status: 'waiting', by: 'Moorthy', mine: false, at: back(5) }]);
rpcStub('drillrig_activity', () => LOG);
rpcStub('drillrig_ticket_news', () => 1);
rpcStub('drillrig_tickets', () => [{ id: 1, kind: 'problem', state: 'answered', made_at: back(60), last_at: back(5), mine: true, answered: true, news: true, says: [{ us: false, text: 'x', at: back(60) }, { us: true, text: 'Fixed', at: back(5) }] }]);
rpcStub('drillrig_ticket_seen', () => null);
const size = (w, h) => p.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const veh = (i, papers) => ({ id: `v${i}`, rigId: RIGS[i].id, type: 'rig', name: '', number: `TN45AB12${10 + i}`, papers, papersAsked: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' });
const seed = (vs) => app((vs) => { window.boreBillApp.saveToStorage('borebill_vehicles', vs); window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed')); }, vs);
const page = () => app(() => { const s = document.querySelector('.nt-sheet'); const t = (q) => [...(s?.querySelectorAll(q) || [])].map((x) => x.innerText.replace(/\s+/g, ' ').trim()); return s ? { sub: s.querySelector('.tt-head p').textContent, labels: t('.nt-lbl'), asks: t('.ak-card'), todo: t('.nt-todo .nr-row'), today: t('.nt-today .nr-row'), more: t('.nr-more') } : null; });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText.replace(/\s+/g, ' ') || '');
const bell = async () => { await app(() => document.getElementById('headerBellBtn').click()); await wait(900); };
const tapRow = async (where, re) => { const ok = await app((w, s) => { const b = [...document.querySelectorAll(`${w} .nr-row`)].find((x) => new RegExp(s).test(x.innerText)); b?.click(); return b?.tagName; }, where, re.source); await wait(600); return ok; };
const looks = async (name) => {
    for (const [w, h] of [[360, 640], [411, 860], [430, 932], [1366, 768]]) {
        await size(w, h); await wait(300);
        const bad = await popupProblems(name);
        const cut = await app(() => [...document.querySelectorAll('.nr-row *, .ak-card *')].filter((x) => x.children.length === 0 && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline' && !x.closest('.dr-logo') && !x.querySelector('.dr-logo') && x.textContent !== 'DrillRig').map((x) => x.textContent).slice(0, 5));
        const wide = await app(() => [...document.querySelectorAll('.tt-body')].some((b) => b.scrollWidth > b.clientWidth + 1));
        check(`${name} ${w}px: nothing cut, nothing on top`, !bad.length && !cut.length && !wide, { bad, cut, wide });
        await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    }
    await size(411, 860); await wait(200);
};
async function as(role) {
    await app((role, rigs) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u1', userName: 'Mani', companyId: 'c1', companyName: 'Sri Murugan Borewells', role, perms: {}, rigs, companies: [], invites: [], currentRigId: rigs[0].id, updatedAt: Date.now() })), role, RIGS);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(3200);
    // The activity log asks for a signed-in session: one is put there only now, after the start.
    await app(() => localStorage.setItem('drillrig_auth', JSON.stringify({ access_token: 'x.y.z', refresh_token: 'r', token_type: 'bearer', expires_in: 99999, expires_at: Math.floor(Date.now() / 1000) + 99999, user: { id: 'u1' } })));
}

await size(411, 860); await freshCompany();
await app((rig) => {
    const a = window.boreBillApp;
    a.history = [{ id: 'b1', createdAt: new Date().toISOString(), billNo: 'AB-171', billDate: new Date().toISOString().slice(0, 10), custName: 'Murugan', custPhone: '', custLocation: 'Rasipuram', rigId: rig, payments: [],
        snapshot: { docType: 'INVOICE', totalDepth: 400, grandTotal: 59500, balancePayable: 59500, initialAdvanceAmount: 0, slabDetails: [], extraItems: [] } }];
    a.saveToStorage('borebill_history', a.history, []);
}, RIGS[0].id);

await step('A one of each', async () => {
    LOG = [act(3, 'create', 50, {}), act(2, 'update', 120, { paid: 55500, prevPaid: 45500 }), act(1, 'update', 130, {})];
    await as('owner');
    await seed([veh(0, [{ key: 'insurance', till: ymd(-2) }])]);
    await app(() => window.boreBillApp.switchTab('tab-brand')); // the tiles are drawn when the Menu opens
    await p.waitForFunction(() => [...document.querySelectorAll('.menu-tile')].some((x) => x.querySelector('strong').textContent === 'Support' && x.querySelector('.menu-tile-n')), { timeout: 9000 }); // asked 6 s after the start
    await bell();
    const s = await page();
    check('A1 head: "1 needs your OK, N to do"', /^1 needs your OK, \d+ to do$/.test(s?.sub || ''), s);
    check('A2 question: who and what, then the money and the bill', /Moorthy: remove a payment\?/.test(s.asks[0]) && /₹5,000 cash, bill AB-168, Murugan/.test(s.asks[0]) && /Don't allow Allow/.test(s.asks[0]), s.asks);
    check('A3 paper row: "Insurance, Rig 1", when it ended, "2 days late"', s.todo.some((t) => /^Insurance, Rig 1 Ended .* 2 days late$/.test(t)), s.todo);
    check('A4 today: answer, new bill with feet, payment with what is left; a change of nothing is left out', s.labels.includes('Today') && s.today.length === 3 && /answered you/.test(s.today[0]) && /New bill AB-171, ₹59,500 Moorthy, Murugan, 400 ft \d+:\d\d [AP]M/.test(s.today[1]) && /Payment ₹10,000 Bill AB-171, ₹4,000 left, Moorthy/.test(s.today[2]), s.today);
    await looks('one');
    const m = await messageProblems('page', { moves: true }); check('A5 a message lies on nothing', !m.length, m);
});
await step('B taps', async () => {
    await tapRow('.nt-todo', /Insurance/);
    check('B1 one paper: its own popup', /Insurance/.test(await top()) && /Expired 2 days ago/.test(await top()) && /Renewed/.test(await top()) && /Tomorrow/.test(await top()), await top());
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((b) => /Tomorrow/.test(b.textContent)).click()); await wait(700);
    const s = await page();
    check('B2 Tomorrow: the row is gone, the page stays', s && !s.todo.some((t) => /Insurance/.test(t)), s);
    await tapRow('.nt-today', /New bill/);
    check('B3 the bill opens, the page is closed', !(await page()) && await app(() => /AB-171/.test([...document.querySelectorAll('[role="dialog"], .modal-overlay, .bdm, .cdm2, [id*="etail"]')].filter((x) => x.getClientRects().length).map((x) => x.innerText).join(' '))));
    await app(() => window.boreBillApp.closeBillDetailModal?.()); await closeSheets(); await wait(300);
    await bell(); await tapRow('.nt-today', /answered/);
    check('B4 the answer: My tickets', /My tickets/.test(await top()), await top());
    await closeSheets(); await wait(300);
});
await step('C 12 rigs, 36 papers, a busy day', async () => {
    await app(() => localStorage.removeItem('borebill_papers_later'));
    LOG = Array.from({ length: 40 }, (_, i) => act(100 - i, i % 2 ? 'update' : 'create', i + 1, i % 2 ? { paid: 100000 * i, prevPaid: 0, total: 9999999, custName: 'A very long customer name with initials K R S Subramaniam' } : { total: 9999999, custName: 'A very long customer name with initials K R S Subramaniam' }));
    await seed(RIGS.map((_, i) => veh(i, [{ key: 'insurance', till: ymd(i - 3) }, { key: 'fc', till: ymd(i + 1) }, { key: 'permit', till: ymd(3) }]))); await wait(500);
    await bell();
    const s = await page();
    check('C1 one papers row; 5 of today and Show all', s.todo.filter((t) => /papers due/.test(t)).length === 1 && s.today.length === 6 && /Show all \(40\)/.test(s.more[0]), s);
    await looks('many');
    await app(() => document.querySelector('.nr-more').click()); await wait(300);
    check('C2 Show all', (await page()).today.length === 41);
    await tapRow('.nt-todo', /papers due/);
    const t = await app(() => { const x = [...document.querySelectorAll('.tt-sheet')].pop(); return { n: x.querySelectorAll('.nr-row').length, b: [...x.querySelectorAll('.nr-acts button')].map((y) => y.textContent.trim()) }; });
    check('C3 the small popup: every paper, Later and Open papers', t.n >= 30 && t.b.join() === 'Later,Open papers', t);
    await looks('papers');
    await app(() => [...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('.nr-row')[4].click()); await wait(600);
    check('C4 a paper in it: its own popup', /Renewed/.test(await top()), await top());
    await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop().click()); await wait(300);
    await tapRow('.nt-todo', /papers due/);
    await app(() => [...document.querySelectorAll('.nr-acts button')].find((b) => /Later/.test(b.textContent)).click()); await wait(600);
    check('C5 Later: the row is gone, the page stays', !(await page()).todo.some((x) => /papers due/.test(x)));
    await closeSheets(); await wait(300);
});
await step('D a tap on a phone message about papers', async () => {
    await app(() => localStorage.removeItem('borebill_papers_later'));
    await seed([veh(0, [{ key: 'insurance', till: ymd(3) }])]); await wait(1200);
    await app(() => localStorage.removeItem('drillrig_auth'));
    await p.goto(`${p.url().split('?')[0]}?reminders=1&card=papers`, { waitUntil: 'networkidle0' }); await wait(2600);
    check('D1 the page and that paper open; the address is clean', !!(await page()) && /3 days left/.test(await top()) && !/card=|reminders=/.test(p.url()), { t: await top(), u: p.url() });
    await closeSheets(); await wait(300);
});
await step('D2 a tap with the app open: the way is cleared, the right page comes', async () => {
    const say = (d) => app((d) => { const ch = new MessageChannel(); window.__heard = false; ch.port1.onmessage = () => { window.__heard = true; }; navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: d, ports: [ch.port2] })); }, d);
    const titles = () => app(() => [...document.querySelectorAll('.tt-sheet h2')].map((x) => x.textContent));
    await app(() => { window.boreBillApp.openSupport(); }); await wait(300);
    await say({ type: 'drillrig-open-reminders', card: 'papers' }); await wait(900);
    check('D2a the app says it heard; Support is closed; Notifications and that paper are open', await app(() => window.__heard) && (await titles())[0] === 'Notifications' && /3 days left/.test(await top()), await titles());
    await say({ type: 'drillrig-open-reminders', card: 'bills' }); await wait(700);
    check('D2b several bills: Bills, nothing on top', await app(() => document.querySelector('.tab-panel.active').id) === 'tab-history' && !(await titles()).length, await titles());
    await say({ type: 'drillrig-open-reminders', card: 'expenses-2026-12-26' }); await wait(700);
    const day = await app(() => [...document.querySelectorAll('.tab-panel.active, .tt-sheet')].map((x) => x.innerText.slice(0, 300)).join(' '));
    check('D2c money spent: Expenses of that day', /26 Dec/.test(day), day);
    await say({ type: 'drillrig-open-msg', title: 'New prices', body: 'Read <b>this</b>' }); await wait(500);
    check('D2d our own message: its words, as text', (await titles()).join() === 'New prices' && /Read <b>this<\/b>/.test(await top()), await top());
    await say({ type: 'drillrig-open-home' }); await wait(500);
    check('D2e the 8 PM total: Home, nothing on top', await app(() => document.querySelector('.tab-panel.active').id) === 'tab-home' && !(await titles()).length, await titles());
    await closeSheets();
});
await step('E the manager', async () => {
    await as('manager'); await bell();
    const s = await page();
    check('E1 no questions to answer, no Today of the business', s && !s.asks.length && !s.today.some((t) => /New bill|Payment/.test(t)), s);
    await closeSheets();
});
await finish();
