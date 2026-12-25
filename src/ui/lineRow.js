// One white box with rows: picture, name, a small line, something on the right (button, switch, ›).
// The look is Support's (styles/support.css "su-*"); used by the staff app, Aadhaar and Find.
import { el } from './sheet.js';
import { icon } from './icon.js';
import { svg3d } from './icons3d.js';

/** art: a 3D picture's name, or an element of its own (a person's face). onclick = the whole row is a button. */
export function lineRow({ art, title, sub = '', end = null, onclick = null, cls = '' }) {
    const pic = typeof art === 'string' ? el('span', { class: 'su-pic', 'aria-hidden': 'true' }) : art;
    if (typeof art === 'string') pic.innerHTML = svg3d(art, 36);
    return el(onclick ? 'button' : 'div', { type: onclick ? 'button' : undefined, class: `su-row${cls ? ` ${cls}` : ''}`, onclick }, [
        pic, el('span', { class: 'su-tx' }, [typeof title === 'string' ? el('strong', { text: title }) : title, typeof sub === 'string' ? (sub ? el('small', { text: sub }) : null) : sub]),
        end || (onclick ? icon('chevron-right') : null)
    ]);
}
export const lineBox = (rows, cls = '') => el('div', { class: `su-box${cls ? ` ${cls}` : ''}` }, rows.filter(Boolean));
export const lineBtn = (text, onclick, cls = '') => el('button', { type: 'button', class: `ln-btn${cls ? ` ${cls}` : ''}`, text, onclick });

/** A switch (the quick menu's look). onChange(on) may return false or a promise of false: it goes back. */
export function lineSwitch(on, label, onChange) {
    let now = Boolean(on);
    const b = el('button', { type: 'button', role: 'switch', 'aria-label': label }, [el('i')]);
    const paint = () => { b.className = `qm-sw${now ? ' is-on' : ''}`; b.setAttribute('aria-checked', String(now)); };
    b.addEventListener('click', async () => {
        now = !now; paint();
        if ((await onChange(now)) === false) { now = !now; paint(); }
    });
    paint();
    return b;
}
/** Label over value, one under the other: [[label, value, end]]; empty ones are left out. */
export const kvBox = (rows) => el('div', { class: 'su-box' }, rows.filter((r) => r && r[1]).map(([k, v, end]) => el('div', { class: 'su-row ln-kv' }, [
    el('span', { class: 'su-tx' }, [el('small', { text: k }), typeof v === 'string' ? el('strong', { text: v }) : v]), end || null
])));
