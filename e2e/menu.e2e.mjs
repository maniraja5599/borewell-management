// The Menu in groups (owner pick A, 31 Dec 2026): each person's pages, red numbers, every page opens, phones to computer.
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';

const { p, OUT, app, check, step, finish, freshCompany } = await startHarness('menu');
const size = (w, h = 860, phone = true) => p.setViewport({ width: w, height: h, isMobile: phone, hasTouch: phone });
const menu = async () => { await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300); };
const groups = () => app(() => Object.fromEntries([...document.querySelectorAll('.menu-group')].map((g) => [g.getAttribute('aria-label'), [...g.querySelectorAll('.menu-tile')].map((t) => t.querySelector('strong').textContent)])));
const number = (t) => app((t) => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === t)?.querySelector('.menu-tile-n')?.textContent || '', t);
const as = async (role, perms = {}) => { const a = accessOf(role, RIGS.slice(0, 2)); await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), { ...a, perms: { ...a.perms, ...perms } }); await p.reload({ waitUntil: 'load' }); await wait(1100); await menu(); };
const book = (list) => app((list) => { const T = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()); const D = (n) => new Date(Date.parse(`${T}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
    window.boreBillApp.saveToStorage('borebill_bookings', list.map(([id, d]) => ({ id, name: id, phone: '', village: 'V', feet: 300, job: 'new', dia: '6.5"', date: D(d), rigId: '', status: 'open', payments: [], createdAt: T, updatedAt: T, by: { id: 'local', name: 'Me' } })));
    window.dispatchEvent(new CustomEvent('drillrig:bookings-changed')); }, list);
const closeAll = () => app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));

await size(411); await freshCompany();

await step('G1 before signing in', async () => {
    await menu(); const g = await groups();
    check('G1 settings and help are in their groups, nothing twice', g['Bill settings']?.join() === 'Rates & slabs,Bill look,WhatsApp bill,Recycle bin' && ['Company profile', 'Backup', 'Colour theme'].every((x) => g['My business'].includes(x)) && ['Help guide', 'Support'].every((x) => g.DrillRig.includes(x)) && new Set(Object.values(g).flat()).size === Object.values(g).flat().length, g);
    check('G1 a new user sees no red number', !(await app(() => document.querySelectorAll('.menu-tile-n').length)));
});
await step('G2 every page opens and comes back', async () => {
    const names = Object.values(await groups()).flat(); const dead = [];
    for (const n of names) {
        await closeAll(); await menu();
        await app((n) => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === n).click(), n); await wait(450);
        if (!await app(() => Boolean([...document.querySelectorAll('.tt-overlay, [role="dialog"]')].some((x) => x.getClientRects().length) || document.querySelector('.tab-panel.active').id !== 'tab-brand' || !document.getElementById('settingsBackBar').hidden))) dead.push(n);
    }
    check('G2 every page opens', !dead.length && names.length >= 10, { dead, names });
    for (const [n, v] of [['WhatsApp bill', 'set-view-whatsapp'], ['Colour theme', 'set-view-theme'], ['Backup', 'set-view-vault'], ['Company profile', 'set-view-company']]) {
        await closeAll(); await menu();
        await app((n) => [...document.querySelectorAll('.menu-tile')].find((x) => x.querySelector('strong').textContent === n).click(), n); await wait(300);
        const s = await app((v) => ({ title: document.getElementById('settingsBackTitle').textContent, on: document.getElementById(v).checkVisibility(), menu: document.getElementById('menuTiles').checkVisibility() }), v);
        check(`G2 ${n}: its page with its name on top`, s.title === n && s.on && !s.menu, s);
        await app(() => document.getElementById('settingsBackBtn').click()); await wait(200);
        check(`G2 ${n}: back to the Menu`, await app(() => document.getElementById('menuTiles').checkVisibility()));
    }
});
await step('G3 red numbers: only where something waits', async () => {
    await as('owner');
    await book([['a', 0], ['b', 0], ['c', -1], ['d', 3]]);
    await menu();
    check('G3 two today and one gone by = 3; the one in 3 days does not count', await number('Bookings') === '3', await number('Bookings'));
    check('G3 a page where nothing waits has none', !(await number('Customers')) && !(await number('Stock')) && !(await number('Support')));
    check('G3 the live line is there for a screen reader, not on the screen', await app(() => { const s = [...document.querySelectorAll('.menu-tile')].find((x) => /Bookings/.test(x.textContent)).querySelector('small'); return /4 coming · 2 today · 1 late/.test(s.textContent) && s.getBoundingClientRect().width <= 1; }));
});
await step('G4 who sees what', async () => {
    const all = async () => Object.values(await groups()).flat();
    for (const role of ['manager', 'office', 'driver']) {
        await as(role, { bills: true, expenses: true }); const g = await all();
        check(`G4 ${role}: no page that belongs to the owner`, !['Company profile', 'Backup', 'WhatsApp bill', 'Colour theme', 'Rates & slabs', 'Bill look', 'My plan'].some((x) => g.includes(x)) && ['Recycle bin', 'Support', 'Help guide'].every((x) => g.includes(x)), g);
    }
    await as('viewer'); const v = await all();
    check('G4 view only: no settings, no bin', !['Company profile', 'Backup', 'WhatsApp bill', 'Colour theme', 'Recycle bin'].some((x) => v.includes(x)) && v.includes('Help guide'), v);
});
await step('G5 looks right on every screen', async () => {
    await as('owner');
    for (const [w, h, phone] of [[360, 780, true], [411, 860, true], [430, 932, true], [844, 390, true], [820, 1180, true], [1100, 700, false], [1440, 900, false]]) {
        await size(w, h, phone); await wait(500); await menu();
        const s = await app(() => { const tiles = [...document.querySelectorAll('.menu-tile')]; const per = new Set([...document.querySelectorAll('.menu-group:nth-child(4) .menu-tile')].map((t) => Math.round(t.getBoundingClientRect().left))).size;
            return { wide: document.documentElement.scrollWidth - innerWidth, per, low: tiles.filter((t) => t.getBoundingClientRect().height < 44).length, cut: tiles.filter((t) => { const a = t.querySelector('strong'); return a.scrollWidth > a.clientWidth + 1 || a.getBoundingClientRect().height > 36; }).map((t) => t.innerText),
                over: tiles.filter((t) => { const n = t.querySelector('.menu-tile-n')?.getBoundingClientRect(); const b = t.querySelector('strong').getBoundingClientRect(); return n && n.bottom > b.top; }).length }; });
        check(`G5 ${w}: four in a row, two lines at most, nothing cut or on top of a name`, s.wide <= 0 && s.per === 4 && !s.low && !s.cut.length && !s.over, s);
        await p.screenshot({ path: `${OUT}/menu-${w}.png` });
    }
});
await step('G6 computer: number and keys', async () => {
    await size(1440, 900, false); await wait(500); await app(() => window.boreBillApp.switchTab('tab-home')); await wait(300);
    const row = () => app(() => document.querySelector('.side-item[data-side="Bookings"] .menu-tile-n')?.textContent || '');
    check('G6 the number stands in the side menu on every page', await row() === '3', await row());
    await book([['a', 0], ['d', 3]]); await wait(700);
    check('G6 it changes by itself', await row() === '1', await row());
    for (const [k, tab] of [['e', 'tab-expenses'], ['c', 'tab-customers'], ['r', 'tab-rates'], ['m', 'tab-brand']]) { await p.keyboard.press(k); await wait(300); const on = await app(() => document.querySelector('.tab-panel.active').id); check(`G6 key ${k.toUpperCase()}`, on === tab, on); }
});

await finish();
