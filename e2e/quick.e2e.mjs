// Quick menu bar and the wish line (owner, 23 Dec 2026): always on Home, Find on the other pages, Edit, most used first.
import { startHarness, wait } from './harness.mjs';
const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('quick');
const go = async (t) => { await app((t) => window.boreBillApp.switchTab(t), t); await wait(350); };
const bar = () => app(() => { const b = document.getElementById('quickBar'); const w = document.getElementById('quickWish'); const vis = (e) => !!e && e.getClientRects().length > 0;
    return { on: vis(b), t: [...b.querySelectorAll('.qm-q')].map((x) => x.lastElementChild.innerText.trim()), btn: vis(document.getElementById('headerDashboardBtn')),
        cut: [...b.querySelectorAll('.qm-q > span:last-child')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.innerText), small: [...b.querySelectorAll('.qm-q')].filter((x) => x.offsetWidth < 44 || x.offsetHeight < 44).length,
        wish: vis(w) ? w.innerText.replace(/\s+/g, ' ').trim() : '', side: document.documentElement.scrollWidth - innerWidth }; });
const top = () => app(() => [...document.querySelectorAll('.tt-sheet h2')].pop()?.textContent || '');
const closeTop = async () => { await app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click()); await wait(350); };
const tapBar = async (t) => { await app((t) => [...document.querySelectorAll('#quickBar .qm-q')].find((x) => x.lastElementChild.innerText.trim() === t)?.click(), t); await wait(500); };
const rowBtn = (name, sel) => app((name, sel) => document.querySelector(`.qm-row[data-page="${name}"] ${sel}`)?.click(), name, sel);

await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await freshCompany();
await step('Q1 Home: always there', async () => {
    await go('tab-home'); const b = await bar();
    check('Q1 Stock, Bookings, Bits, Hammers, Staff, Rates & slabs, Edit (Expenses is in the bottom bar); in the page, nothing cut', b.on && b.t.join() === 'Stock,Bookings,Bits,Hammers,Staff,Rates & slabs,Edit' && !b.cut.length && !b.small && b.side <= 0, b);
    await app(() => { const s = [...document.querySelectorAll('#tab-home, .main-content, html')]; s.forEach((e) => { e.scrollTop = 500; }); window.scrollTo(0, 500); }); await wait(200);
    check('Q1b still on screen after scrolling', await app(() => { const r = document.getElementById('quickBar').getBoundingClientRect(); return r.top >= 0 && r.bottom < 200; }));
    await p.screenshot({ path: `${OUT}/home-360.png` });
    for (const [n, re] of [['Stock', /Stock/], ['Bits', /^Bits$/], ['Hammers', /^Hammers$/], ['Staff', /Staff/]]) { await tapBar(n); check(`Q1c ${n} opens`, re.test(await top()), await top()); await closeTop(); }
    await tapBar('Rates & slabs'); check('Q1d Rates & slabs opens its page', await app(() => document.querySelector('.tab-panel.active').id) === 'tab-rates');
});
await step('Q2 other pages: no bar, the button there is Ask DrillRig (29 Dec 2026)', async () => {
    for (const t of ['tab-history', 'tab-bill', 'tab-brand']) { await go(t); check(`Q2 no bar on ${t}`, !(await bar()).on); }
    await go('tab-history'); await app(() => document.getElementById('headerDashboardBtn').click()); await wait(350);
    check('Q2b the button opens Ask DrillRig', /Ask DrillRig/.test(await top())); await closeTop();
});
await step('Q3 Edit', async () => {
    await go('tab-home'); await tapBar('Edit'); check('Q3 opens', await top() === 'Quick menu');
    const pr = await popupProblems('Q3'); check('Q3b every button can be tapped, nothing on top of anything', !pr.length, pr);
    await p.screenshot({ path: `${OUT}/edit-360.png` });
    await rowBtn('Bits', '.qm-sw'); await rowBtn('Customers', '.qm-sw'); await rowBtn('Rates & slabs', '.qm-mv'); await wait(150);
    check('Q3c "Most used first" went off with an own order', await app(() => document.querySelector('.qm-sw').getAttribute('aria-checked')) === 'false');
    await closeTop(); const t = (await bar()).t; check('Q3d the bar follows at once', t.includes('Customers') && !t.includes('Bits') && t.includes('Hammers') && t.indexOf('Rates & slabs') < t.indexOf('Staff'), t);
    await wait(600); await p.reload({ waitUntil: 'networkidle0' }); await wait(800); await go('tab-home');
    check('Q3e remembered after opening the app again', (await bar()).t.join() === t.join(), (await bar()).t);
    await tapBar('Customers'); check('Q3f a page that is a tab opens', await app(() => document.querySelector('.tab-panel.active').id) === 'tab-customers');
});
await step('Q4 most used first, counted from the Menu too', async () => {
    await app(() => localStorage.removeItem('drillrig_quick_menu')); await go('tab-brand');
    for (let i = 0; i < 5; i++) { await app(() => [...document.querySelectorAll('#menuTiles .menu-tile')].find((x) => x.querySelector('strong').textContent === 'Help guide').click()); await wait(200); await app(() => [...document.querySelectorAll('.tt-sheet .is-close, .hg-close')].pop()?.click()); await wait(150); }
    await go('tab-home'); const b = await bar(); check('Q4 Help guide came first', b.t[0] === 'Help guide' && b.t.includes('Stock'), b.t);
    await app(() => { document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()); localStorage.setItem('drillrig_quick_menu', '{"on":5,"uses":[1]'); }); await go('tab-history'); await go('tab-home');
    check('Q4b damaged memory: the usual bar', (await bar()).t.join() === 'Stock,Bookings,Bits,Hammers,Staff,Rates & slabs,Edit', (await bar()).t);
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
await step('Q5m more than one message: swipe, by itself, close one (owner, 29 Dec 2026)', async () => {
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    const putAll = (list) => app((list) => { localStorage.setItem('drillrig_notice', JSON.stringify({ user: '', at: Date.now(), notices: list })); }, list);
    const now = () => app(() => { const w = document.getElementById('quickWish'); const c = [...w.querySelectorAll('.qm-card')]; const on = c.filter((x) => getComputedStyle(x).visibility === 'visible'); const r = w.getBoundingClientRect();
        return { t: on.map((x) => x.querySelector('strong').textContent).join('|'), n: c.length, dots: w.querySelectorAll('.qm-dots i').length, h: Math.round(r.height), x: r.left + 90, y: r.top + r.height / 2, side: document.documentElement.scrollWidth - innerWidth, inert: c.filter((x) => x.inert).length }; });
    const swipe = async (dy) => { const n = await now(); await p.touchscreen.touchStart(n.x, n.y); await p.touchscreen.touchMove(n.x, n.y + dy / 2); await p.touchscreen.touchMove(n.x, n.y + dy); await p.touchscreen.touchEnd(); await wait(650); };
    await putAll([{ id: 21, pic: 'f-newyear', title: 'Happy New Year!', body: 'Good bores and a good year to you and your family. From DrillRig' }, { id: 22, pic: 'gift', title: 'Free till 31 March', body: 'Every feature is free.' }, { id: 23, pic: 'bell', title: 'Third' }]);
    await go('tab-history'); await go('tab-home'); const a = await now(); check('Q5m1 the wish first, three dots, the others cannot be reached', a.t === 'Happy New Year!' && a.dots === 3 && a.n === 3 && a.inert === 2 && a.side <= 0, a);
    const run = await app(() => document.getElementById('quickWish').getAnimations({ subtree: true }).length); check('Q5m2 crackers move', run > 20, run); await wait(900); await p.screenshot({ path: `${OUT}/wish-many.png` });
    await swipe(-50); const b = await now(); check('Q5m3 swipe up: the next, same height', b.t === 'Free till 31 March' && b.h === a.h, b); await p.screenshot({ path: `${OUT}/wish-second.png` });
    await swipe(50); check('Q5m4 swipe down: the one before', (await now()).t === 'Happy New Year!', await now());
    await swipe(50); check('Q5m5 round and round', (await now()).t === 'Third', await now());
    await app(() => document.querySelector('#quickWish .qm-dots').click()); await wait(650); check('Q5m6 a tap on the dots: the next', (await now()).t === 'Happy New Year!', await now());
    await app(() => document.querySelector('#quickWish .is-on .qm-x').click()); await wait(650); const c = await now(); check('Q5m7 the cross closes only this one', c.t === 'Free till 31 March' && c.dots === 2, c);
    await wait(6300); check('Q5m8 changes by itself', (await now()).t === 'Third', await now());
    await app(() => document.querySelector('#quickWish .is-on .qm-x').click()); await wait(300); const d = await now(); check('Q5m9 one left: no dots, stands still', d.t === 'Free till 31 March' && d.dots === 0, d);
    for (const f of ['f-pongal', 'f-christmas', 'f-deepavali']) { await putAll([{ id: f, pic: f, title: `Happy ${f.slice(2)}!`, body: 'Good bores and a good year to you and your family. From DrillRig' }]); await go('tab-history'); await go('tab-home'); const n = await app(() => document.getElementById('quickWish').getAnimations({ subtree: true }).length); check(`Q5m ${f} moves`, n > 5, n); await wait(1500); await p.screenshot({ path: `${OUT}/${f}.png` }); }
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await go('tab-history'); await go('tab-home'); check('Q5n less motion: a still picture', await app(() => document.getElementById('quickWish').getAnimations({ subtree: true }).length) === 0);
    await app(() => localStorage.removeItem('drillrig_notice')); await go('tab-history'); await go('tab-home');
});
await step('Q6 widths', async () => {
    for (const w of [320, 411, 430, 800]) { await p.setViewport({ width: w, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await go('tab-home'); const b = await bar(); check(`Q6 ${w} px fits`, b.on && b.side <= 0 && !b.cut.length, b); if (w !== 800) await p.screenshot({ path: `${OUT}/home-${w}.png` }); }
    await p.setViewport({ width: 1366, height: 800 }); await wait(2500); await go('tab-home'); const b = await bar(); check('Q6b computer: no bar, the side menu has every page; Ask DrillRig stays at the top right', !b.on && b.btn, b);
});
await finish();
