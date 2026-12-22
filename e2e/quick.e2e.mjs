// Quick menu bar and the wish line (owner, 23 Dec 2026): always on Home, ⊞ on the other pages, Edit, most used first.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('quick');
const go = async (t) => { await app((t) => window.boreBillApp.switchTab(t), t); await wait(350); };
const bar = () => app(() => { const b = document.getElementById('quickBar'); const w = document.getElementById('quickWish'); const vis = (e) => !!e && e.getClientRects().length > 0;
    return { on: vis(b), over: b.classList.contains('is-over'), t: [...b.querySelectorAll('.qm-q')].map((x) => x.innerText.trim()), btn: vis(document.getElementById('headerDashboardBtn')), exp: document.getElementById('headerDashboardBtn').getAttribute('aria-expanded'),
        cut: [...b.querySelectorAll('.qm-q > span:last-child')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.innerText), small: [...b.querySelectorAll('.qm-q')].filter((x) => x.offsetWidth < 44 || x.offsetHeight < 44).length,
        wish: vis(w) ? w.innerText.replace(/\s+/g, ' ').trim() : '', side: document.documentElement.scrollWidth - innerWidth }; });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet h2')].pop()?.textContent || '');
const closeTop = async () => { await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(350); };
const tapBar = async (t) => { await app((t) => [...document.querySelectorAll('#quickBar .qm-q')].find((x) => x.innerText.trim() === t)?.click(), t); await wait(500); };
const rowBtn = (name, sel) => app((name, sel) => document.querySelector(`.qm-row[data-page="${name}"] ${sel}`)?.click(), name, sel);

await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await freshCompany();
await step('Q1 Home: always there', async () => {
    await go('tab-home'); const b = await bar();
    check('Q1 Stock, Tools, Staff, Expenses, Edit; in the page, nothing cut', b.on && !b.over && b.t.join() === 'Stock,Tools,Staff,Expenses,Edit' && !b.cut.length && !b.small && b.side <= 0, b);
    await app(() => { const s = [...document.querySelectorAll('#tab-home, .main-content, html')]; s.forEach((e) => { e.scrollTop = 500; }); window.scrollTo(0, 500); }); await wait(200);
    check('Q1b still on screen after scrolling', await app(() => { const r = document.getElementById('quickBar').getBoundingClientRect(); return r.top >= 0 && r.bottom < 200; }));
    await p.screenshot({ path: `${OUT}/home-360.png` });
    for (const [n, re] of [['Stock', /Stock/], ['Tools', /Bits|Tools|Hammers/i], ['Staff', /Staff/], ['Expenses', /Expense/]]) { await tapBar(n); check(`Q1c ${n} opens`, re.test(await top()), await top()); await closeTop(); }
});
await step('Q2 other pages: ⊞ slides it down over the page', async () => {
    await go('tab-history'); let b = await bar(); check('Q2 closed at first, ⊞ there', !b.on && b.btn && b.exp === 'false', b);
    const y = () => app(() => Math.round(document.querySelector('#tab-history').getBoundingClientRect().top)); const y0 = await y();
    await app(() => document.getElementById('headerDashboardBtn').click()); await wait(350); b = await bar();
    check('Q2b down, the page does not jump', b.on && b.over && b.exp === 'true' && await y() === y0, { ...b, y: await y(), y0 });
    const hit = await app(() => [...document.querySelectorAll('#quickBar .qm-q')].every((x) => { const r = x.getBoundingClientRect(); return x.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }));
    check('Q2c nothing covers it', hit); await p.screenshot({ path: `${OUT}/bills-360.png` });
    await p.touchscreen.tap(180, 500); await wait(300); check('Q2d a tap on the page puts it back', !(await bar()).on);
    await closeTop();
    await go('tab-history'); await app(() => document.getElementById('headerDashboardBtn').click()); await wait(300); await tapBar('Staff');
    check('Q2e a page opens and the bar goes back', /Staff/.test(await top()) && !(await bar()).on); await closeTop();
    await go('tab-bill'); check('Q2f not on New Bill', !(await bar()).on);
});
await step('Q3 Edit', async () => {
    await go('tab-home'); await tapBar('Edit'); check('Q3 opens', await top() === 'Quick menu');
    const pr = await popupProblems('Q3'); check('Q3b every button can be tapped, nothing on top of anything', !pr.length, pr);
    await p.screenshot({ path: `${OUT}/edit-360.png` });
    await rowBtn('Tools', '.qm-sw'); await rowBtn('Customers', '.qm-sw'); await rowBtn('Expenses', '.qm-mv'); await wait(150);
    check('Q3c "Most used first" went off with an own order', await app(() => document.querySelector('.qm-sw').getAttribute('aria-checked')) === 'false');
    await closeTop(); const t = (await bar()).t; check('Q3d the bar follows at once', t.includes('Customers') && !t.includes('Tools') && t.indexOf('Expenses') < t.indexOf('Stock'), t);
    await wait(600); await p.reload({ waitUntil: 'networkidle0' }); await wait(800); await go('tab-home');
    check('Q3e remembered after opening the app again', (await bar()).t.join() === t.join(), (await bar()).t);
    await tapBar('Customers'); check('Q3f a page that is a tab opens', await app(() => document.querySelector('.tab-panel.active').id) === 'tab-customers');
});
await step('Q4 most used first, counted from the Menu too', async () => {
    await app(() => localStorage.removeItem('drillrig_quick_menu')); await go('tab-brand');
    for (let i = 0; i < 5; i++) { await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => x.querySelector('strong').textContent === 'Help guide').click()); await wait(200); await app(() => [...document.querySelectorAll('.tt-sheet .is-close, .hg-close')].pop()?.click()); await wait(150); }
    await go('tab-home'); const b = await bar(); check('Q4 Help guide came first', b.t[0] === 'Help guide' && b.t.includes('Stock'), b.t);
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); localStorage.setItem('drillrig_quick_menu', '{"on":5,"uses":[1]'); }); await go('tab-history'); await go('tab-home');
    check('Q4b damaged memory: the usual bar', (await bar()).t.join() === 'Stock,Tools,Staff,Expenses,Edit', (await bar()).t);
});
await step('Q5 a wish above the bar, until closed', async () => {
    const put = (n) => app((n) => { const d = new Date(); const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; localStorage.setItem('drillrig_notice', JSON.stringify({ user: '', at: Date.now(), notice: { from: y, till: y, ...n } })); }, n);
    await put({ id: 7, pic: 'gift', title: 'Happy Pongal! <img src=x onerror=alert(1)>', body: 'Good bores this year. We thank every owner who tried DrillRig, and we wish you water at every point.' });
    await go('tab-history'); check('Q5 not on Bills', !(await bar()).wish); await go('tab-home'); const b = await bar();
    check('Q5b shown as plain text, nothing sticks out', /Happy Pongal! <img/.test(b.wish) && b.side <= 0 && await app(() => !document.querySelector('#quickWish img[src="x"]')), b);
    await p.screenshot({ path: `${OUT}/wish-360.png` });
    const x = await app(() => { const r = document.querySelector('#quickWish .qm-x').getBoundingClientRect(); return [r.width, r.height]; }); check('Q5c close is finger size', x[0] >= 44 && x[1] >= 44, x);
    await app(() => document.querySelector('#quickWish .qm-x').click()); await wait(200); check('Q5d closed', !(await bar()).wish);
    await go('tab-history'); await go('tab-home'); check('Q5e stays closed', !(await bar()).wish);
    await put({ id: 8, pic: 'zzz', title: 'Hello' }); await go('tab-home'); check('Q5f the next one shows, even with an unknown picture', /Hello/.test((await bar()).wish));
});
await step('Q6 widths', async () => {
    for (const w of [320, 411, 430, 800]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await go('tab-home'); const b = await bar(); check(`Q6 ${w} px fits`, b.on && b.side <= 0 && !b.cut.length, b); if (w !== 800) await p.screenshot({ path: `${OUT}/home-${w}.png` }); }
    await p.setViewport({ width: 1366, height: 800 }); await wait(2500); await go('tab-home'); const b = await bar(); check('Q6b computer: no bar, the side menu has every page', !b.on && !b.btn, b);
});
await finish();
