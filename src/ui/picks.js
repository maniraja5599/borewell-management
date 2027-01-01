// A row of big buttons of which one is on (Add purchase, owner's pick A, 1 Jan 2027): sizes, shops, paid how.
//   picks(name, options, value, onPick, { cols, off }) → { el, get, set(options, value) }
//   options: [{ key, label, sub?, pic? }]. off: true → a tap on the one that is on takes it off ('').
import { el } from './sheet.js';
import { svg3d } from './icons3d.js';

/** A thing's 3D picture. */
export function pic3d(name, size = 26, cls = 'pk-pic') {
    const s = el('span', { class: cls, 'aria-hidden': 'true' });
    s.innerHTML = svg3d(name, size);
    return s;
}

export function picks(name, options, value, onPick, { cols = 3, off = false, label = '' } = {}) {
    let list = options;
    let on = value;
    const box = el('div', { class: `pk is-${cols}`, role: 'group', 'data-pk': name, ...(label ? { 'aria-label': label } : {}) });
    const paint = () => box.replaceChildren(...list.map((o) => el('button', {
        type: 'button', class: `pk-b${o.key === on ? ' is-on' : ''}${o.more ? ' is-more' : ''}`, 'aria-pressed': String(o.key === on), 'data-k': o.key,
        onclick: () => {
            if (o.more) { o.more(); return; }
            if (o.key === on && !off) return;
            on = o.key === on ? '' : o.key;
            paint();
            onPick?.(on);
        }
    }, [o.pic ? pic3d(o.pic, 24) : null, el('span', { class: 'pk-t' }, [el('b', { text: o.label }), o.sub ? el('small', { text: o.sub }) : null])])));
    paint();
    return { el: box, get: () => on, set: (options2, value2) => { list = options2 || list; on = value2; paint(); } };
}
