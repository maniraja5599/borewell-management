// Look of the app (owner pick A, 1 Jan 2027): the page, every choice kept and seen, colour for the business, the rest for this phone.
import { startHarness, wait } from './harness.mjs';
import { accessOf, RIGS } from './tenrigs-data.mjs';

const { p, app, check, step, finish, freshCompany } = await startHarness('look');
const open = async () => { await app(() => { const a = window.boreBillApp; a.switchTab('tab-brand', false, false); a.switchSettingsView('set-view-theme'); }); await wait(350); };
const tap = async (id) => { await app((id) => document.querySelector(`#lookPage [data-id="${id}"]`).click(), id); await wait(300); };
const css = (sel, k) => app((s, k) => getComputedStyle(document.querySelector(s))[k], sel, k);
const kept = () => app(() => ({ look: JSON.parse(localStorage.getItem('drillrig_look') || 'null'), theme: JSON.parse(localStorage.getItem('borebill_brand') || '{}').theme, own: JSON.parse(localStorage.getItem('borebill_brand') || '{}').themeColor, meta: document.querySelector('meta[name="viewport"]').content, attr: document.documentElement.getAttribute('data-theme') }));
await p.setViewport({ width: 411, height: 860, isMobile: true, hasTouch: true }); await freshCompany();

await step('L1 the page', async () => {
    await app(() => window.boreBillApp.switchTab('tab-brand', false, false)); await wait(300);
    check('L1 the Menu tile says the colour', await app(() => [...document.querySelectorAll('.menu-tile')].some((t) => t.querySelector('strong').textContent === 'Look of the app' && /Emerald/.test(t.textContent))));
    await open(); const s = await app(() => ({ cards: [...document.querySelectorAll('#lookPage h3')].map((x) => x.textContent).join(), colours: document.querySelectorAll('#lookPage .lk-c').length, on: [...document.querySelectorAll('#lookPage .is-on')].map((x) => x.dataset.id).join(), back: Boolean(document.querySelector('#lookPage .lk-back')), h: [...document.querySelectorAll('#lookPage button')].every((b) => b.getBoundingClientRect().height >= 44), wide: document.documentElement.scrollWidth <= innerWidth }));
    check('L1 four cards, 16 colours and my own, normal is chosen', s.cards === 'Colour,Letter size,Letters,Easier to use' && s.colours === 17 && s.on === 'emerald,normal,inter', s);
    check('L1 nothing to take back yet, fingers can hit it, it fits', !s.back && s.h && s.wide, s);
});
await step('L2 a colour goes everywhere, money stays green', async () => {
    await tap('royal'); const k = await kept();
    check('L2 kept with the business', k.theme === 'royal' && k.attr === 'royal' && !k.look, k);
    check('L2 the card on top and the + of New Bill are blue', await css('#lookPage .lk-live', 'backgroundColor') === 'rgb(30, 58, 138)' && /29, 78, 216|30, 58, 138/.test(await app(() => { const b = document.querySelector('.b-nav-fab .b-nav-icon') || document.querySelector('.b-nav-fab'); const s = getComputedStyle(b); return s.backgroundImage + s.backgroundColor; })));
    await app(() => window.boreBillApp.switchTab('tab-history', false, false)); await wait(300);
    check('L2 Received is green', await css('#histTotalReceived', 'color') === 'rgb(21, 128, 61)');
    await p.reload({ waitUntil: 'load' }); await wait(900); check('L2 there again after opening the app', (await kept()).attr === 'royal' && await css('html', 'color') !== '');
    await open(); await app(() => { const i = document.querySelector('#lookPage .is-own input'); i.value = '#ffee00'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(700);
    const o = await kept(); const main = await app(() => getComputedStyle(document.documentElement).getPropertyValue('--brand-primary').trim());
    check('L2 my own colour: kept, and dark enough for white words', o.theme === 'own' && o.own === '#ffee00' && main !== '#ffee00' && /^#[0-9a-f]{6}$/.test(main), { o, main });
});
await step('L3 letters of this phone', async () => {
    await tap('large'); let k = await kept(); check('L3 Large: the page is drawn 389 to 391 wide', /^width=(389|391|37\d),/.test(k.meta) && k.look.size === 'large', k);
    await tap('lexend'); check('L3 Lexend on the Menu and its head', /Lexend/.test(await css('body', 'fontFamily')) && /Lexend/.test(await css('#lookPage h3', 'fontFamily')));
    check('L3 the bill paper keeps its letters', /^"?Inter/.test(await css('#printableBillCard', 'fontFamily')), await css('#printableBillCard', 'fontFamily'));
    await p.reload({ waitUntil: 'load' }); await wait(900); k = await kept(); check('L3 both are there again', k.look.size === 'large' && k.look.letters === 'lexend' && !/^width=(430|device)/.test(k.meta), k);
});
await step('L4 Sunlight, less movement, buzz', async () => {
    await open(); const before = await css('#lookPage .lk-h small', 'color'); await tap('sun'); const after = await css('#lookPage .lk-h small', 'color');
    check('L4 Sunlight: darker notes', before !== after && after === 'rgb(15, 23, 42)', { before, after });
    await tap('calm'); check('L4 less movement', await app(() => document.documentElement.classList.contains('is-calm') && parseFloat(getComputedStyle(document.querySelector('.lk-sw i')).transitionDuration) < 0.01));
    const has = await app(() => Boolean(document.querySelector('#lookPage [data-id="buzz"]')));
    if (has) { await app(() => { window.zz = 0; navigator.vibrate = () => { window.zz++; return true; }; }); await tap('buzz'); await p.tap('#lookPage [data-id="normal"]'); await wait(300); check('L4 a tap buzzes', await app(() => window.zz) >= 2, await app(() => window.zz)); } else check('L4 no buzz switch where the phone cannot', await app(() => !navigator.vibrate || !matchMedia('(pointer: coarse)').matches));
});
await step('L5 back to normal and once more back', async () => {
    await tap('back'); let k = await kept(); check('L5 all as it was at first', k.look === null && k.theme === 'emerald' && /^width=430,|device-width/.test(k.meta) && !await app(() => document.documentElement.className.match(/is-(sun|calm)/)) && !(await app(() => document.documentElement.style.getPropertyValue('--t-main'))), k);
    await tap('back'); k = await kept(); check('L5 Put my look back', k.theme === 'own' && k.look.letters === 'lexend' && k.look.sun === true, k); await tap('back');
});
await step('L6 Chittu does it, with Undo', async () => {
    await app(() => window.boreBillApp.openAsk({ q: 'Make the letters bigger' })); await wait(2600);
    check('L6 letters Large', (await kept()).look?.size === 'large' && /Letters: Large/.test(await app(() => document.querySelector('.ask-log, .ask, [class*="ask"]').closest('.tt-overlay')?.textContent || document.body.textContent)));
    await app(() => [...document.querySelectorAll('.tt-overlay button')].filter((b) => /^\W*Undo/.test(b.textContent.trim())).pop()?.click()); await wait(900); check('L6 Undo', (await kept()).look === null, await kept());
    await app(() => document.querySelectorAll('.tt-overlay').forEach((o) => o.remove()));
});
await step('L7 staff: their own letters, no colour', async () => {
    const a = accessOf('driver', RIGS.slice(0, 2)); await app((a) => localStorage.setItem('drillrig_access_v1', JSON.stringify(a)), a); await p.reload({ waitUntil: 'load' }); await wait(1100); await open();
    const c = await app(() => [...document.querySelectorAll('#lookPage h3')].map((x) => x.textContent).join()); check('L7 Letter size yes, Colour no', c === 'Letter size,Letters,Easier to use', c);
    await tap('xl'); check('L7 it works for them', (await kept()).look.size === 'xl');
});
await step('L8 a computer', async () => {
    await p.setViewport({ width: 1280, height: 800, isMobile: false, hasTouch: false }); await p.reload({ waitUntil: 'load' }); await wait(1000); await open();
    const c = await app(() => [...document.querySelectorAll('#lookPage h3')].map((x) => x.textContent).join()); check('L8 Ctrl and + instead of letter size', !/Letter size/.test(c) && await app(() => /Ctrl/.test(document.getElementById('lookPage').textContent)), c);
});
await finish();
