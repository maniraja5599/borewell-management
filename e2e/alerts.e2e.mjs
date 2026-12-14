// Reminders in the header (v2.75.0): 📄 papers slide in the top display (insurance / FC / permit /
// road tax, expired or within 30 days; stays until renewed) and the 🔔 on the Dashboard button while a
// reminder is new (goes back to ▦ once the Reminders box is seen). Tap the slide → sheet → Renewed.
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
    const b = document.getElementById('headerDashboardBtn');
    return {
        slide: s && s.style.display !== 'none', text: t?.textContent || '', badge: document.getElementById('marqueePapersBadge')?.textContent || '',
        fits: t ? t.scrollWidth <= t.clientWidth + 1 : false,
        bell: b?.classList.contains('ha-on'), tone: b?.dataset.tone, count: b?.querySelector('.ha-count')?.textContent || ''
    };
});
const showSlide = () => app(() => {
    document.querySelectorAll('.header-dynamic-marquee .marquee-slide').forEach((s) => s.classList.remove('active', 'exit-up'));
    document.getElementById('marqueeSlide5').classList.add('active');
});

await freshCompany();
await step('H1 nothing due: no slide, normal Dashboard button', async () => {
    const s = await state();
    check('H1 no papers slide, no bell', !s.slide && !s.bell, s);
});
await step('H2 insurance expired: red slide + red bell', async () => {
    await seed([rig([{ key: 'insurance', till: ymd(-2) }, { key: 'puc', till: ymd(-5) }])]);
    await wait(500);
    const s = await state();
    check('H2 slide "Insurance ·1234" EXPIRED (PUC not on the slide)', s.slide && s.text === 'Insurance ·1234' && s.badge === 'EXPIRED', s);
    check('H3 bell on, red, count 1', s.bell && s.tone === 'red' && s.count === '1', s);
    await showSlide(); await wait(300);
    check('H4 slide text fits at 390 px', (await state()).fits);
    await p.screenshot({ path: `${OUT}/H2-390.png`, clip: { x: 0, y: 0, width: 390, height: 120 } });
    await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(400);
    check('H5 slide text fits at 360 px', (await state()).fits);
    const bb = await app(() => { const r = document.getElementById('headerDashboardBtn').getBoundingClientRect(); return [r.width, r.height, r.right <= innerWidth]; });
    check('H6 bell stays a 38–40 px square inside the screen', bb[0] >= 37 && bb[0] <= 41 && bb[1] >= 37 && bb[1] <= 41 && bb[2], bb);
    await p.screenshot({ path: `${OUT}/H5-360.png`, clip: { x: 0, y: 0, width: 360, height: 120 } });
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true }); await wait(300);
});
await step('H7 tap bell → Bills, NEW tag, bell back to Dashboard', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300);
    const url0 = p.url();
    await app(() => document.getElementById('headerDashboardBtn').click()); await wait(700);
    const r = await app(() => ({ tab: document.querySelector('#tab-history.active, #tab-history:not([hidden])') ? 1 : 0, isNew: document.getElementById('paperDueCard')?.classList.contains('rm-new'), dash: !!document.getElementById('remindersDashLink') }));
    check('H7 stayed in the app, Bills open, paper card tagged NEW, Dashboard link in the box', p.url() === url0 && r.tab && r.isNew && r.dash, r);
    await p.screenshot({ path: `${OUT}/H7-box.png` });
    check('H8 bell off after seeing', !(await state()).bell);
    await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
    check('H9 still off after reopening the app', !(await state()).bell && (await state()).slide);
});
await step('H10 a new paper due → bell again', async () => {
    await app(() => window.boreBillApp.switchTab('tab-bill')); await wait(300); // on Bills the box on screen counts as read
    await seed([rig([{ key: 'insurance', till: ymd(-2) }]), sup([{ key: 'fc', till: ymd(12) }, { key: 'permit', till: ymd(40) }])]);
    await wait(500);
    const s = await state();
    check('H10 slide "2 papers due" 1 EXPIRED (permit at 40 days not counted)', s.text === '2 papers due' && s.badge === '1 EXPIRED', s);
    check('H11 bell back with 1 new', s.bell && s.count === '1', s);
    await app(() => window.boreBillApp.switchTab('tab-history')); await wait(2200);
    check('H11b Reminders box on screen 1.5 s on Bills = read', !(await state()).bell);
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
