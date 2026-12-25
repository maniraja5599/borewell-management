// The ONE "which rig?" picker for every screen (owner, 22 Dec 2026: "10 rig iruntha … dropdown list venum").
//   up to 3 short names  → buttons side by side, as before
//   4 or more, or a long name (a lorry number) → one line "Rig 1 ▾"; tap = a list with everything
//   that is known about each rig, and a search box when the list is long.
//   list: true → always the one line, also for 2 rigs (Expenses, owner 25 Dec 2026)
// options: [{ key, label, sub? }]. "All" and "Office" are options like any other.
import { el, openSheet, seg, input } from './sheet.js';
import { icon, paintIcons } from './icon.js';
import { rigById } from '../cloud/access.js';
import { storage, STORAGE_KEYS } from '../data/storage.js';
import { rigSlot } from './rigArt.js';

const BUTTONS = 4; // most buttons in a row group (3 rigs + All / Office)
const SHORT = 13; // letters that fit a button on a 360 px phone
const SEARCH_FROM = 7;

export const needsList = (options) => options.length > BUTTONS || options.some((o) => String(o.label).length > SHORT);

/** Rig names in one line: "Rig 1, Rig 2"; many → "Rig 1, Rig 2 + 8 more"; every one of `all` rigs → "All 12 rigs". */
export function rigNames(names, { all = 0, show = 2 } = {}) {
    const list = (names || []).filter(Boolean);
    if (all > show + 1 && list.length === all) return `All ${all} rigs`;
    return list.length > show + 1 ? `${list.slice(0, show).join(', ')} + ${list.length - show} more` : list.join(', ');
}

/** "TN 45 AB 1210 · 3 staff" under a rig's name in the list. */
function rigSub(id) {
    if (!rigById(id)) return '';
    const lorry = (storage.getList(STORAGE_KEYS.vehicles) || []).find((v) => v && !v.deleted && v.rigId === id && v.type === 'rig')?.number || '';
    const n = (storage.getList(STORAGE_KEYS.workers) || []).filter((w) => w && w.rigId === id && w.status !== 'left').length;
    return [lorry !== rigById(id).name ? lorry : '', n ? `${n} staff` : ''].filter(Boolean).join(' · ');
}

const artOf = (key) => (rigById(key) ? rigSlot('tt-tile', key, 30) : el('span', { class: 'tt-tile is-grey' }, [icon(/off|none|^$/i.test(String(key)) ? 'building-2' : 'list')]));

/** The list of rigs with a search box, opened straight away. */
export function pickRig(title, options, value, onPick) {
    const sheet = openSheet({ title, sub: `${options.filter((o) => rigById(o.key)).length} rigs`, ic: 'rig' });
    const list = el('div', { class: 'tt-card tt-picks', role: 'radiogroup', 'aria-label': title });
    const none = el('p', { class: 'tt-empty', text: 'No rig with this name.', hidden: true });
    const rows = options.map((o) => {
        const on = o.key === value;
        const sub = o.sub ?? rigSub(o.key);
        const row = el('button', { type: 'button', class: `tt-pick${on ? ' is-on' : ''}`, role: 'radio', 'aria-checked': String(on), 'data-key': String(o.key ?? ''), onclick: () => { sheet.close(); if (!on) onPick(o.key); } }, [
            artOf(o.key),
            el('span', { class: 'tt-row-main' }, [el('strong', { text: o.label }), sub ? el('small', { text: sub }) : null]),
            el('span', { class: 'tt-pick-mark', 'aria-hidden': 'true' }, [icon('check')])
        ]);
        return { row, text: `${o.label} ${sub}`.toLowerCase().replace(/\s+/g, '') };
    });
    list.append(...rows.map((r) => r.row));
    let search = null;
    if (options.length >= SEARCH_FROM) {
        search = input(`rpFind${Math.random().toString(36).slice(2, 7)}`, { type: 'search', placeholder: 'Search name or lorry number', 'aria-label': 'Search rigs' });
        search.addEventListener('input', () => {
            const q = search.value.toLowerCase().replace(/\s+/g, '');
            rows.forEach((r) => { r.row.hidden = !r.text.includes(q); });
            none.hidden = rows.some((r) => !r.row.hidden);
        });
    }
    sheet.body.append(...[search, list, none].filter(Boolean));
    paintIcons();
    sheet.scroller.scrollTop = 0;
}

/** The picker element. onChange(key) runs when another one is chosen. */
export function rigPick(name, options, value, onChange, { title = 'Which rig?', list = false } = {}) {
    if (!list && !needsList(options)) return seg(name, options, value, onChange);
    let now = value;
    const text = el('strong', { text: options.find((o) => o.key === now)?.label || title });
    let art = rigSlot('rp-ic', now, 24);
    const swapArt = () => { const n = rigSlot('rp-ic', now, 24); art.replaceWith(n); art = n; };
    const change = el('small', { text: 'Change', hidden: !options.some((o) => o.key === now) }); // nothing chosen yet = nothing to change
    const box = el('button', {
        type: 'button', class: 'rp-line', id: `${name}Pick`, 'aria-haspopup': 'dialog', 'aria-label': `${title} ${text.textContent}`,
        onclick: () => pickRig(title, options, now, (k) => {
            now = k;
            swapArt();
            text.textContent = options.find((o) => o.key === k)?.label || '';
            change.hidden = false;
            box.setAttribute('aria-label', `${title} ${text.textContent}`);
            onChange(k);
        })
    }, [art, text, change, icon('chevron-down')]);
    return box;
}
