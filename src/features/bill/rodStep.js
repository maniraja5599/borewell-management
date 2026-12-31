// "+1 rod" (owner, 31 Dec 2026, asked for by a rig owner: "feet should go up by 20, not 50"): the
// − / + of Depth stay at 50 ft; a small "+1 rod" beside the name Depth adds one drill rod, and the number box has
// "− 1 rod", "+ 1 rod", the depth counted in rods, and the rod length of this company (20 ft until changed).
import { STORAGE_KEYS } from '../../data/storage.js';
import { el } from '../../ui/sheet.js';
import { fastBtn } from '../../ui/fastBtn.js';

export const ROD_FT = 20;
export const ROD_SIZES = [5, 10, 15, 20, 25, 30];
/** One drill rod of this company in feet. */
export const rodFt = (brand) => { const n = Math.round(Number(brand?.rodLengthFt)); return n >= 1 && n <= 40 ? n : ROD_FT; };

/** 500 ft → "500 ft = 25 rods"; 510 ft → "510 ft = 25 rods + 10 ft"; nothing typed → "1 rod = 20 ft". */
export function rodsText(ft, rod = ROD_FT) {
    const f = Math.round(Number(ft) || 0);
    const n = Math.floor(f / rod);
    if (n < 1) return `1 rod = ${rod} ft`;
    const left = f - n * rod;
    return `${f.toLocaleString('en-IN')} ft = ${n} rod${n === 1 ? '' : 's'}${left ? ` + ${left} ft` : ''}`;
}

/** The chips on the cards (index.html, tapped like − / +): how many feet one tap adds. */
export function paintRodChips(app) {
    const rod = rodFt(app.brand);
    document.querySelectorAll('.rod-chip').forEach((b) => {
        b.dataset.step = String(rod);
        b.title = `+ ${rod} ft`;
        b.setAttribute('aria-label', `${b.dataset.target === 'oldBoreDepth' ? 'Old bore' : 'Depth'}: add 1 rod, ${rod} ft`);
    });
}

/** The rod row of the number box. stepBy(ft) moves the number there. Returns { node, paint(digits) }. */
export function rodRow(app, stepBy) {
    const minus = fastBtn(el('button', { type: 'button', class: 'ap-chip dp-rod' }), () => stepBy(-rodFt(app.brand)));
    const plus = fastBtn(el('button', { type: 'button', class: 'ap-chip dp-rod is-plus' }), () => stepBy(rodFt(app.brand)));
    const say = el('span', { 'aria-live': 'polite' });
    let last = '';
    const sizes = el('div', { class: 'dp-pipes dp-rodsizes', role: 'group', 'aria-label': 'Length of one rod in feet', hidden: true }, ROD_SIZES.map((n) => el('button', {
        type: 'button', class: 'ap-chip dp-pipe', 'data-rod': String(n), text: `${n} ft`,
        onclick: () => {
            app.brand.rodLengthFt = n;
            app.saveToStorage(STORAGE_KEYS.brand, app.brand);
            open(false);
            paintRodChips(app);
            paint(last);
        }
    })));
    const change = el('button', { type: 'button', class: 'dp-rodlen', 'aria-expanded': 'false', onclick: () => open(sizes.hidden) }, [say, el('u', { text: 'Rod length' })]);
    const open = (on) => { sizes.hidden = !on; change.setAttribute('aria-expanded', String(on)); };
    const paint = (digits) => {
        last = digits;
        const rod = rodFt(app.brand);
        minus.textContent = '− 1 rod';
        plus.textContent = '+ 1 rod';
        minus.setAttribute('aria-label', `Take away 1 rod, ${rod} ft`);
        plus.setAttribute('aria-label', `Add 1 rod, ${rod} ft`);
        say.textContent = rodsText(digits, rod);
        sizes.querySelectorAll('[data-rod]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.rod) === rod));
    };
    return { node: el('div', { class: 'dp-rodbox' }, [el('div', { class: 'dp-rods' }, [minus, plus]), change, sizes]), paint };
}

export function initRodStep(app) {
    if (!app) return;
    paintRodChips(app);
    const orig = app.calculateAndRender.bind(app);
    app.calculateAndRender = (...args) => { const out = orig(...args); paintRodChips(app); return out; };
}
