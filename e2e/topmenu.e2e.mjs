// v2.76 (owner, 14 Dec 2026): New Bill top display date row, option A, and Menu profile, option P1.
//   npm run build && npx vite preview --port 4173      (in one terminal)
//   node e2e/topmenu.e2e.mjs                             (in another)
// D: "‹ 📅 Today · 14 Dec ›" + round 🗑 — fits inside the box at every phone width (the app is drawn
//    411 wide and scaled), Yesterday / older days yellow, Tomorrow red with the warning line.
// M: Menu banner with logo (initials when none) + business name + town, ✎ → Company profile; chips:
//    sync · Free · N days left · Plan: 1 rig (tap → Plan sheet). No "Your plan" card while all is free.
import { startHarness, wait } from './harness.mjs';

const { p, OUT, check, app, step, freshCompany, finish, popupProblems } = await startHarness('topmenu');
const R1 = '00000000-0000-4000-8000-00000000bb01';
await freshCompany();
await app((r) => localStorage.setItem('drillrig_access_v1', JSON.stringify({ userId: 'u-own', userName: 'Murugan', companyId: 'c1', companyName: 'Sri Murugan Borewells', role: 'owner', perms: {}, accessRev: '1', rigs: [{ id: r, name: 'Rig 1', bill_prefix: 'SM', is_default: true, active: true, archived: false, trial_ends_at: new Date(Date.now() + 100 * 864e5).toISOString(), paid_until: null }], companies: [], invites: [], currentRigId: r, updatedAt: Date.now() })), R1);

const row = () => app(() => {
    const head = document.querySelector('.tb-head').getBoundingClientRect();
    const clear = document.querySelector('.tb-head-clear').getBoundingClientRect();
    const date = document.querySelector('.tb-head .tb-date');
    const d = date.getBoundingClientRect();
    const warn = document.querySelector('.tb-date-warn');
    return {
        txt: document.querySelector('.tb-date-txt').textContent, inside: clear.right <= head.right - 4 && d.right < clear.left && clear.width >= 32,
        changed: date.classList.contains('is-changed'), future: date.classList.contains('is-future'), warn: !warn.hidden,
        oneLine: d.height <= 36, wide: document.documentElement.scrollWidth > innerWidth + 1, clearTxt: document.querySelector('.tb-head-clear').textContent.trim()
    };
});
const step1 = (label) => app((l) => document.querySelector(`.tb-date-step[aria-label="${l}"]`).click(), label);

for (const w of [320, 360, 411, 430]) {
    await step(`D1 ${w}px: Today, Clear inside the box`, async () => {
        await p.setViewport({ width: w, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        await p.reload({ waitUntil: 'networkidle0' }); await wait(900);
        await app(() => window.boreBillApp.switchTab('tab-bill', false, false)); await wait(300);
        const r = await row();
        check(`D1 ${w}px: "Today · …", round 🗑 inside the box, one line, no side scroll`, /^Today · \d+ [A-Z][a-z]{2}$/.test(r.txt) && r.inside && r.oneLine && !r.wide && r.clearTxt === '' && !r.changed, r);
        await p.screenshot({ path: `${OUT}/d1_${w}.png`, clip: { x: 0, y: 0, width: w, height: 120 } });
    });
}
await step('D2 ‹ → Yesterday, yellow', async () => {
    await step1('Day before'); await wait(200);
    const r = await row();
    check('D2 ‹ → "Yesterday · …", yellow border, no warning', /^Yesterday · /.test(r.txt) && r.changed && !r.warn && r.inside, r);
});
await step('D3 older day → weekday + date', async () => {
    await step1('Day before'); await wait(200);
    const r = await row();
    check('D3 two days back → "Sat 12 Dec" style', /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) \d+ [A-Z][a-z]{2}( \d{4})?$/.test(r.txt) && r.changed, r);
});
await step('D4 › to tomorrow → red + warning', async () => {
    for (let i = 0; i < 3; i++) { await step1('Next day'); await wait(120); }
    const r = await row();
    check('D4 "Tomorrow · …" red with the warning line', /^Tomorrow · /.test(r.txt) && r.future && r.warn && r.inside, r);
    await step1('Day before'); await wait(200);
    const back = await row();
    check('D4b back to Today: plain again', /^Today · /.test(back.txt) && !back.future && !back.warn && !back.changed, back);
});

// ---------------------------------------------------------------- Menu
const signIn = () => app(() => {
    document.getElementById('accSignedOut').hidden = true;
    document.getElementById('accSignedIn').hidden = false;
    document.getElementById('accName').textContent = 'Mani Raja';
    document.getElementById('accEmail').textContent = 'owner@gmail.com';
});
const menu = () => app(() => {
    const vis = (e) => !!e && e.offsetParent !== null;
    const hero = document.getElementById('accHero');
    return {
        hero: vis(hero), name: hero?.querySelector('strong')?.textContent || '', sub: hero?.querySelector('small')?.textContent || '',
        logo: hero?.querySelector('.acc-hero-logo')?.textContent || '', img: !!hero?.querySelector('.acc-hero-logo img'),
        chips: [...document.querySelectorAll('#accChips > *')].filter(vis).map((x) => x.textContent.trim()),
        planCard: !!document.getElementById('planCard'), early: vis(document.getElementById('accEarlyAccess')),
        company: vis(document.querySelector('.acc-company')), wide: document.documentElement.scrollWidth > innerWidth + 1
    };
});
await step('M0 signed out: no banner', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(400);
    const m = await menu();
    check('M0 signed out: no banner, no chips', !m.hero && !m.chips.length, m);
});
await step('M1 banner: initials, name, town; chips; no plan card', async () => {
    await signIn(); await wait(400);
    const m = await menu();
    check('M1 banner "SM" · Sri Murugan Borewells · Owner · Namakkal', m.hero && m.logo === 'SM' && m.name === 'Sri Murugan Borewells' && m.sub === 'Owner · Namakkal' && !m.wide, m);
    check('M2 chips: N days free · 1 rig · sync; long Early Access line and role line hidden', m.chips.length === 3 && /\d+ days? free$/.test(m.chips[0]) && /1 rig$/.test(m.chips[1]) && !m.early && !m.company, m);
    const chipsTop = await app(() => [...document.querySelectorAll('#accChips > *')].filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().top)));
    check('M2b the three chips sit on one line', chipsTop.length === 3 && new Set(chipsTop).size === 1, chipsTop);
    check('M3 no "Your plan" card in the Menu while everything is free', !m.planCard, m);
    const team = await app(() => ({ card: document.getElementById('teamCard')?.offsetParent !== null, tile: [...document.querySelectorAll('#menuTiles .menu-tile strong')].some((x) => x.textContent === 'Team') }));
    check('M3b Team once: the tile, not also the big card', team.tile && !team.card, team);
    await p.screenshot({ path: `${OUT}/m1_menu.png` });
});
await step('M4 Plan chip → sheet', async () => {
    await app(() => document.getElementById('accPlanChip').click()); await wait(500);
    const t = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('M4 My plan: Free till a date, days left, Rig 1, how you got it, when it ends', /My plan/.test(t) && /Free for all rigs till\s+\d+ \w{3} 20\d\d/.test(t) && /Nothing to pay now/.test(t) && /Rig 1/.test(t) && /How you got your days/i.test(t) && /What the plan gives/.test(t), t.slice(0, 200));
    const probs = await popupProblems('plan sheet');
    check('M4b Plan sheet: nothing on top of anything', !probs.length, probs);
    await p.screenshot({ path: `${OUT}/m4_sheet.png` });
    await app(() => document.querySelector('.tt-sheet .is-close')?.click()); await wait(300);
});
await step('M6 sync words never move the other chips; Terms stays inside the app (owner, 23 Dec 2026)', async () => {
    for (const w of [360, 411, 430]) {
        await p.setViewport({ width: w, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await wait(200);
        const seen = await app(() => ['Sync', '6:42 pm', '12:42 pm', 'Syncing', 'Offline', 'Retry', 'Paused', 'Yest'].map((t) => {
            const s = document.getElementById('accSyncText'); s.textContent = t;
            const b = document.getElementById('accSyncBtn');
            return [...document.querySelectorAll('#accChips > *')].map((x) => { const r = x.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}`; }).join(' ') + (b.scrollWidth > b.clientWidth + 1 ? ' CUT' : '');
        }));
        check(`M6 ${w}px: all three chips stay in place, no word cut`, new Set(seen).size === 1 && !/CUT/.test(seen[0]), seen);
        await p.screenshot({ path: `${OUT}/m6_${w}.png` });
    }
    await app(() => document.getElementById('accFreeChip').click()); await wait(500);
    const plan = await app(() => document.querySelector('.tt-sheet')?.innerText || '');
    check('M6b "days free" opens My plan', /My plan/.test(plan), plan.slice(0, 80));
    const url = p.url();
    // The server has other prices than terms.html: the popup shows those of the server.
    await app(() => { const real = window.fetch; window.fetch = (u, o) => (String(u).includes('drillrig_list_prices') ? Promise.resolve(new Response('{"month":[401,301,201,101],"year":[4001,3001,2001,1001]}')) : real(u, o)); });
    await app(() => { document.querySelector('#planGives summary').click(); const s = [...document.querySelectorAll('.tt-body')].pop(); s.scrollTop = 200; document.querySelector('.plan-details').click(); }); await wait(900);
    const t = await app(() => ({ n: document.querySelectorAll('.tt-sheet').length, title: [...document.querySelectorAll('.tt-sheet h2')].map((x) => x.textContent)[1] || '', txt: document.querySelector('.legal-page')?.innerText || '', back: !!document.querySelector('.legal-page a[href*="index.html"]'), pages: 0 }));
    check('M6c Terms opens as a popup on top, with its text', p.url() === url && t.n === 2 && /Half price in the first year/.test(t.txt) && !t.back, { ...t, txt: t.txt.slice(0, 60) });
    check('M6c2 the popup has the prices of today, not those of the file', /4,001[\s\S]*401[\s\S]*1,001[\s\S]*101/.test(t.txt) && /2 rigs together\s+₹3,500\s+₹7,002/.test(t.txt) && !/2,999|4,498/.test(t.txt), t.txt.match(/1st rig.*|.*you pay half.*/g));
    await p.screenshot({ path: `${OUT}/m6c_terms.png` });
    await p.goBack().catch(() => {}); await wait(500);
    const b1 = await app(() => ({ sheets: document.querySelectorAll('.tt-sheet').length, legal: !!document.querySelector('.legal-page'), top: [...document.querySelectorAll('.tt-body')].pop()?.scrollTop }));
    check('M6d phone back: My plan again, same place', b1.sheets === 1 && !b1.legal && b1.top > 0, b1);
    await p.goBack().catch(() => {}); await wait(500);
    const b2 = await app(() => ({ sheets: document.querySelectorAll('.tt-sheet').length, tab: document.querySelector('.tab-panel.active')?.id }));
    check('M6e back again: the Menu, not Home', b2.sheets === 0 && b2.tab === 'tab-brand', b2);
});
await step('M7 Full report opened from Bills, phone back → Bills', async () => {
    await app(() => window.boreBillApp.switchTab('tab-history', false, false)); await wait(300);
    await p.evaluate(() => { location.href = './dashboard.html'; }); await wait(1500);
    await p.goBack({ waitUntil: 'load' }); await wait(1500);
    const tab = await app(() => document.querySelector('.tab-panel.active')?.id);
    check('M7 back on the page they left', tab === 'tab-history', tab);
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
});
await step('M5 logo shows; ✎ opens Company profile', async () => {
    await app(() => {
        const a = window.boreBillApp;
        a.brand.logoDataUrl = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>');
        a.renderProfileHero();
    });
    const m = await menu();
    await app(() => document.querySelector('.acc-hero-edit').click()); await wait(400);
    const open = await app(() => { const v = document.getElementById('set-view-company'); return !!v && v.offsetParent !== null; });
    check('M5 logo picture in the banner; ✎ opens Company profile', m.img && open, { img: m.img, open });
    await app(() => { window.boreBillApp.brand.logoDataUrl = ''; window.boreBillApp.switchSettingsView('menu'); });
});
await finish();
