// "Look of the app" (Menu, owner pick A, 1 Jan 2027): everything on one page, seen at once in the card on top.
// Colour = for the whole business, only the owner sees it. The rest = this phone only, for everybody.
import { isOwnerOrLocal } from '../../cloud/access.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { COLOURS, LETTERS, OWN, SIZES, buzz, canBuzz, colourOf, isHex, isNormal, isPhone, letterNames, loadLetters, phoneLook, setPhoneLook } from '../../ui/look.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { el } from '../../ui/sheet.js';

/** The words under the Menu tile. */
export function lookSub(app) {
    const s = phoneLook(); const out = [];
    if (isOwnerOrLocal()) out.push(colourOf(app.brand)[1]);
    if (s.size !== 'normal') out.push(`${SIZES.find((x) => x[0] === s.size)[1]} letters`);
    if (s.letters !== 'inter') out.push(letterNames(s.letters));
    if (s.sun) out.push('Sunlight');
    return out.length > 1 ? out.slice(0, 3).join(' · ') : isOwnerOrLocal() ? `${out[0]} · colour, letter size` : out[0] || 'Letter size, Sunlight';
}
/** The one way to change the colour of the business (this page and Ask DrillRig). */
export function saveColour(app, key, own = '') {
    if (key !== OWN && !COLOURS.some((c) => c[0] === key)) return false;
    if (key === OWN && !isHex(own)) return false;
    app.brand.theme = key; if (key === OWN) app.brand.themeColor = own.toLowerCase();
    app.saveToStorage(STORAGE_KEYS.brand, app.brand);
    app.applyBrandToUI();
    return true;
}

export function initLookPage(app) {
    let before = null; // what was there before "Back to normal"
    const box = () => document.getElementById('lookPage');
    const shown = () => app._settingsView === 'set-view-theme';
    const again = (id) => { draw(); box()?.querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true }); };
    const phone = (patch, id) => { before = null; if (!setPhoneLook(patch)) app.showToast('⚠️ Could not keep it: this phone is full'); again(id); };
    const colour = (key, own, id) => { before = null; saveColour(app, key, own); again(id); };

    const card = (title, whose, kids, cls = '') => el('section', { class: `lk-card ${cls}`, 'aria-label': title }, [el('div', { class: 'lk-h' }, [el('h3', { text: title }), el('small', { text: whose })]), ...kids]);
    const pick = (on, id, cls, onclick, kids) => el('button', { type: 'button', class: `${cls}${on ? ' is-on' : ''}`, 'aria-pressed': String(on), 'data-id': id, onclick }, kids);

    function colours() {
        const now = colourOf(app.brand);
        const dot = (c) => pick(c[0] === now[0], c[0], 'lk-c', () => colour(c[0], '', c[0]), [el('i', { style: `background:${c[2]}` }), el('span', { text: c[1] })]);
        const wheel = el('input', { type: 'color', 'aria-label': 'Choose your own colour', value: isHex(app.brand.themeColor) ? app.brand.themeColor : now[2] });
        let t = 0;
        // Seen while the finger moves; kept a moment after it rests (every saved change goes to the other phones).
        wheel.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => colour(OWN, wheel.value, OWN), 350); });
        const own = el('label', { class: `lk-c is-own${now[0] === OWN ? ' is-on' : ''}`, 'data-id': OWN }, [el('i', now[0] === OWN ? { style: `background:${now[2]}` } : {}), el('span', { text: 'My own' }), wheel]);
        return card('Colour', 'For the whole business', [el('div', { class: 'lk-cs' }, [...COLOURS.map(dot), own])]);
    }
    function sizes(s) {
        const px = { small: 14, normal: 17, large: 21, xl: 25 };
        return card('Letter size', 'This phone', [el('div', { class: 'lk-4' }, SIZES.map(([k, name]) => pick(s.size === k, k, 'lk-b', () => phone({ size: k }, k), [el('b', { style: `font-size:${px[k]}px`, text: 'Aa', 'aria-hidden': 'true' }), el('span', { text: name })])))]);
    }
    const letters = (s) => card('Letters', isPhone() ? 'This phone' : 'This computer', [el('div', { class: 'lk-2' }, LETTERS.map(([k, name]) => pick(s.letters === k, k, 'lk-f', () => phone({ letters: k }, k), [
        el('b', { style: `font-family:"${name}",sans-serif`, text: name }), el('span', { style: `font-family:"${name}",sans-serif`, text: '₹1,18,500' })])))]);
    function easier(s) {
        const row = (k, name, sub) => el('button', { type: 'button', class: 'lk-sw', role: 'switch', 'aria-checked': String(s[k]), 'data-id': k, onclick: () => { const on = !s[k]; phone({ [k]: on }, k); if (k === 'buzz' && on) buzz(); } }, [
            el('span', {}, [el('strong', { text: name }), el('small', { text: sub })]), el('i', { 'aria-hidden': 'true' })]);
        return card('Easier to use', isPhone() ? 'This phone' : 'This computer', [row('sun', 'Sunlight', 'Darker letters and lines, easier to read outside'), row('calm', 'Less movement', 'Pages and Chittu move less'),
            canBuzz() ? row('buzz', 'Buzz on tap', 'A short buzz when a button is tapped') : null].filter(Boolean), 'is-sws');
    }
    function normal(s) {
        const mine = isOwnerOrLocal(); const green = colourOf(app.brand)[0] === 'emerald';
        if (before) return el('button', { type: 'button', class: 'lk-back', 'data-id': 'back', onclick: () => { const b = before; before = null; setPhoneLook(b.phone); if (mine && b.theme) saveColour(app, b.theme, b.own); again('back'); } }, [icon('undo-2'), el('span', { text: 'Put my look back' })]);
        if (isNormal(s) && (green || !mine)) return null;
        return el('button', { type: 'button', class: 'lk-back', 'data-id': 'back', text: 'Back to normal', onclick: () => {
            const b = { phone: s, theme: mine && !green ? app.brand.theme : '', own: app.brand.themeColor || '' };
            setPhoneLook({ size: 'normal', letters: 'inter', sun: false, calm: false, buzz: false }); if (b.theme) saveColour(app, 'emerald');
            before = b; again('back');
        } });
    }
    function draw() {
        const root = box(); if (!root) return;
        const s = phoneLook(); const y = scrollY;
        for (const [k] of LETTERS) loadLetters(k); // each name is shown in its own letters
        root.replaceChildren(...[
            el('div', { class: 'lk-live', 'aria-hidden': 'true' }, [el('div', {}, [el('span', { text: 'Cash with you' }), el('strong', { text: '₹48,500' })]), el('div', {}, [el('b', { text: 'New bill' }), el('em', { text: 'Bill 201, 650 ft' })])]),
            isOwnerOrLocal() ? colours() : null, isPhone() ? sizes(s) : null, letters(s), easier(s),
            isPhone() ? null : el('p', { class: 'lk-note', text: 'Letter size on a computer: hold Ctrl and press + or -.' }), normal(s)
        ].filter(Boolean));
        paintIcons();
        if (scrollY !== y) scrollTo(0, y);
    }
    app.renderLookPage = (open = false) => { if (open) before = null; if (open || shown()) draw(); };
}
