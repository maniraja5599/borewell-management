// Reminders in the header: 📄 papers slide in the top display (insurance / FC / permit / road tax,
// expired or within 30 days; stays until renewed), 🔔 its own button next to ⊞ Dashboard (v2.84.0,
// owner B1) with the number of reminders, and the "🔔 N reminders" line on Bills (owner 2-C); both open
// the Notifications page (owner 1-A, 3-A). Tap the slide → sheet → Renewed.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('alerts');
const ymd = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const seed = (vs) => app((vs) => {
    window.boreBillApp.saveToStorage('borebill_vehicles', vs);
    window.dispatchEvent(new CustomEvent('drillrig:vehicles-changed'));
}, vs);
const rig = (papers) => ({ id: 'veh_rig', rigId: 'local', type: 'rig', name: 'Rig vehicle', number: 'TN45AB1234', papers, papersAsked: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' });
const sup = (papers) => ({ id: 'veh_sup', rigId: 'local', type: 'support', name: 'Support vehicle', number: 'TN28X5678', papers, papersAsked: true, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' });
const state = () => app(() => {
    const s = document.getElementById('marqueeSlide5');
    const t = document.getElementById('marqueePapersText');
    const b = document.getElementById('headerBellBtn');
    const l = document.getElementById('remindersLine');
    return {
        slide: s && s.style.display !== 'none', text: t?.textContent || '', badge: document.getElementById('marqueePapersBadge')?.textContent || '',
        fits: t ? t.scrollWidth <= t.clientWidth + 1 : false,
        bell: !!b, n: b?.classList.contains('has-n') ? b.querySelector('.hb-count').textContent : '', tone: b?.dataset.tone || '',
        line: l && !document.getElementById('remindersBox').hidden ? l.textContent.replace(/\s+/g, ' ').trim() : '', lineTone: l?.dataset.tone || '',
        dash: !!document.getElementById('headerDashboardBtn') && getComputedStyle(document.getElementById('headerDashboardBtn')).display !== 'none'
    };
});
const sheetOpen = () => app(() => { const sh = [...document.querySelectorAll('.tt-sheet')].pop(); return sh ? { title: sh.querySelector('h2')?.textContent, text: sh.innerText.replace(/\s+/g, ' '), hasPaper: /Insurance/.test(sh.querySelector('.nt-todo')?.innerText || ''), isNew: !!sh.querySelector('.nt-todo .nr-new') } : null; });
const closeSheet = () => app(() => [...document.querySelectorAll('.tt-sheet .is-close')].pop()?.click());
const showSlide = () => app(() => {
    document.querySelectorAll('.header-dynamic-marquee .marquee-slide').forEach((s) => s.classList.remove('active', 'exit-up'));
    document.getElementById('marqueeSlide5').classList.add('active');
});

await freshCompany();
await step('H1 nothing due: no slide, bell with no number, ⊞ Dashboard, no line on Bills', async () => {
    const s = await state();
    check('H1 no papers slide, bell plain, Dashboard there, no Bills line', !s.slide && s.bell && !s.n && s.dash && !s.line, s);
});
await step('H2 insurance expired: red slide, 🔔 1 red, red line on Bills', async () => {
    await seed([rig([{ key: 'insurance', till: ymd(-2) }, { key: 'puc', till: ymd(-5) }])]);
    await wait(500);
    const s = await state();
    check('H2 slide "Insurance ·1234" EXPIRED (PUC not on the slide)', s.slide && s.text === 'Insurance ·1234' && s.badge === 'EXPIRED', s);
    check('H3 bell 1, red; Dashboard still there', s.n === '1' && s.tone === 'red' && s.dash, s);
    check('H3b Bills line "1 reminder · 1 new", red', /1 reminder · 1 new/.test(s.line) && s.lineTone === 'red', s);
    await showSlide(); await wait(300);
    check('H4 slide text fits at 390 px', (await state()).fits);
    await p.screenshot({ path: `${OUT}/H2-390.png`, clip: { x: 0, y: 0, width: 390, height: 120 } });
    await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(400);
    check('H5 slide text fits at 360 px', (await state()).fits);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300); // New Bill has no 🔔 ⊞ (owner pick B)
    const bb = await app(() => ['headerBellBtn', 'headerDashboardBtn'].map((id) => { const r = document.getElementById(id), q = r.getBoundingClientRect(); return [r.offsetWidth, r.offsetHeight, q.right <= innerWidth + 4]; })); // offset: the bell may be shaking just now
    check('H6 🔔 is a 38–40 px square, Chittu 48 px, inside the screen at 360 px', bb.every((x, i) => x[0] >= 36 && x[0] <= (i ? 48 : 41) && x[1] === x[0] && x[2]), bb);
    await p.screenshot({ path: `${OUT}/H5-360.png`, clip: { x: 0, y: 0, width: 411, height: 120 } });
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(300);
});
await step('H7 tap 🔔 → Notifications page over the screen, NEW tag; seen → line plain', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300);
    const nb = await app(() => ['headerBellBtn', 'headerDashboardBtn', 'openBrandTabBtn'].map((id) => getComputedStyle(document.getElementById(id).closest('.header-controls, .brand-identity-mini')).display));
    const head = await app(() => Math.round(document.querySelector('.tb-head').getBoundingClientRect().width));
    check('H6b New Bill: no logo, 🔔 or ⊞; bill box uses the width (owner pick B)', nb.every((d) => d === 'none') && head >= 360, { nb, head });
    await app(() => window.boreBillApp.switchTab('tab-customers')); await wait(300);
    const st = await app(() => getComputedStyle(document.getElementById('headerBellBtn')).display);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(300);
    check('H6c other tabs keep 🔔', st !== 'none', st);
    const url0 = p.url();
    await app(() => document.getElementById('headerBellBtn').click()); await wait(700);
    const o = await sheetOpen();
    check('H7 stayed in the app; Notifications page with the paper row, a red dot (new)', p.url() === url0 && o?.title === 'Notifications' && o.hasPaper && o.isNew && /1 to do/.test(o.text) && /2 papers due/.test(o.text) && /days late/.test(o.text), o);
    await p.screenshot({ path: `${OUT}/H7-page.png` });
    await closeSheet(); await wait(400);
    const s = await state();
    check('H8 after seeing: bell still 1 (still due), line "1 reminder" plain; card back off Bills', s.n === '1' && /1 reminder/.test(s.line) && !/new/.test(s.line) && !s.lineTone && await app(() => !!document.getElementById('paperDueCard')?.closest('.rm-hold')), s);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    const s2 = await state();
    check('H9 still seen after reopening the app', !s2.lineTone && s2.slide, s2);
});
await step('H10 a new paper due → line "1 new" again; tap the line → the page', async () => {
    await seed([rig([{ key: 'insurance', till: ymd(-2) }]), sup([{ key: 'fc', till: ymd(12) }, { key: 'permit', till: ymd(40) }])]);
    await wait(500);
    const s = await state();
    check('H10 slide "2 papers due" 1 EXPIRED (permit at 40 days not counted)', s.text === '2 papers due' && s.badge === '1 EXPIRED', s);
    check('H11 line "1 new" again, red', /1 new/.test(s.line) && s.lineTone === 'red', s);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(400);
    await app(() => document.getElementById('remindersLine').click()); await wait(600);
    check('H11b the Bills line opens the Notifications page', (await sheetOpen())?.title === 'Notifications');
    await closeSheet(); await wait(300);
});
await step('H12 tap the slide with one paper → sheet; Tomorrow hides it for today', async () => {
    await seed([rig([{ key: 'road_tax', till: ymd(5) }])]);
    await wait(400);
    const s = await state();
    check('H12 road tax 5 days, amber', s.text === 'Road tax ·1234' && s.badge === '5 DAYS', s);
    await showSlide();
    await app(() => document.getElementById('topDynamicMarquee').click()); await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('H13 sheet: Road tax, 5 days left, Tomorrow / Papers / Renewed', /Road tax/.test(t) && /5 days left/.test(t) && /Tomorrow/.test(t) && /Papers/.test(t) && /Renewed — new date/.test(t), t);
    const probs = await popupProblems('Paper sheet');
    check('H14 nothing overlapping in the sheet', probs.length === 0, probs);
    await p.screenshot({ path: `${OUT}/H13-sheet.png` });
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Tomorrow/.test(b.textContent)).click()); await wait(500);
    check('H15 Tomorrow: slide hidden today', !(await state()).slide);
    await app(() => localStorage.removeItem('drillrig_paper_slide_later'));
    await seed([rig([{ key: 'road_tax', till: ymd(5) }])]); await wait(300);
});
await step('H16 Renewed → the Renew form; saved → slide gone', async () => {
    await showSlide();
    await app(() => document.getElementById('topDynamicMarquee').click()); await wait(500);
    await app(() => [...document.querySelectorAll('.tt-sheet button')].find((b) => /Renewed/.test(b.textContent)).click()); await wait(500);
    const t = await app(() => [...document.querySelectorAll('.tt-sheet')].pop()?.innerText || '');
    check('H16 Renew form opens (+1 year)', /Road tax renewed/.test(t) && /\+1 year/.test(t), t.slice(0, 200));
    await app(() => [...[...document.querySelectorAll('.tt-sheet')].pop().querySelectorAll('button')].find((b) => /^Save$/.test(b.textContent.trim())).click()); await wait(600);
    check('H17 slide gone after renewing', !(await state()).slide, await state());
});
await finish();
