// Shared building blocks for the full-height sheets (Workers, Bits & Hammers, …) in the same look
// as Team & Rigs (styles: team-v2.css "tt-*"). Plain DOM, no innerHTML with user data.
import { icon, paintIcons } from './icon.js';
import { askSaveChanges, formSnapshot } from './unsavedGuard.js';
import { pushBack } from './backGuard.js';
import { has3d, svg3d } from './icons3d.js';
import { isChange } from './viewOnly.js';

export function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children)) if (c !== null && c !== undefined && c !== false) node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    return node;
}

/** One button style everywhere: [icon] label. kind: '' (white), 'pri', 'soft', 'danger'. */
export function btn(label, { kind = '', ic = null, onclick, cls = '', disabled = false } = {}) {
    return el('button', { type: 'button', class: `tt-btn${kind ? ` is-${kind}` : ''}${isChange(label) ? ' is-change' : ''}${cls ? ` ${cls}` : ''}`, onclick, disabled },
        [ic ? icon(ic) : null, el('span', { text: label })]);
}

export const field = (id, label, input, hint) => el('div', { class: 'tt-field' }, [
    el('label', { for: id, text: label }), input, hint ? el('small', { class: 'tt-hint', text: hint }) : null
]);

export const input = (id, attrs = {}) => el('input', { id, class: 'tt-input', autocomplete: 'off', ...attrs });

/**
 * One count box for every "how many" (owner, 19 Dec 2026): − [typed number] +. Tap the number and
 * type it (40 pipes = type 40, not 40 taps); − / + change it by one. `after(n)` is the small text
 * beside the number ("pipes · 800 ft"); `onChange(n)` runs on every change (typing too).
 * Returns { el, input, value() }.
 */
export function countBox(id, { value = 0, min = 0, max = 5000, decimal = false, after = () => '', onChange, lessLabel = 'One less', moreLabel = 'One more', label: aria = 'How many' } = {}) {
    const inp = input(id, { type: 'number', inputmode: decimal ? 'decimal' : 'numeric', min: String(min), max: String(max), step: decimal ? 'any' : '1', value: String(value), 'aria-label': aria, class: 'tt-input sh-step-in' });
    const small = el('small', { text: after(Number(value) || 0) });
    const read = () => {
        const n = Number(inp.value);
        if (inp.value === '' || !Number.isFinite(n)) return min > 0 ? min : 0;
        return Math.min(max, Math.max(min, decimal ? Math.round(n * 10) / 10 : Math.floor(n)));
    };
    const changed = () => { const n = read(); small.textContent = after(n); onChange?.(n); };
    const set = (n) => { inp.value = String(Math.min(max, Math.max(min, n))); changed(); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    inp.addEventListener('input', changed);
    inp.addEventListener('focus', () => inp.select?.());
    inp.addEventListener('blur', () => { if (String(read()) !== inp.value) { inp.value = String(read()); changed(); } });
    const box = el('div', { class: 'sh-step' }, [
        el('button', { type: 'button', class: 'sh-step-b', 'aria-label': lessLabel, text: '−', onclick: () => set(read() - 1) }),
        el('span', { class: 'sh-step-v' }, [inp, small]),
        el('button', { type: 'button', class: 'sh-step-b', 'aria-label': moreLabel, text: '+', onclick: () => set(read() + 1) })
    ]);
    return { el: box, input: inp, value: read };
}

/** Radio pills (one choice). options: [{ key, label }] */
export function seg(name, options, value, onChange) {
    // Four choices: one row when all are short words, else two and two (never 3 + 1 below).
    // With a long word, so nothing is cut ("Kept in god…"): three = each as wide as its words, five or more = two in a row.
    const n = options.length;
    const long = Math.max(0, ...options.map((o) => String(o.label).length));
    const fit = n === 4 ? (long <= 7 ? ' is-four' : ' is-pairs') : long <= 11 ? '' : n === 3 ? ' is-auto' : n > 4 ? ' is-pairs' : '';
    return el('div', { class: `tt-seg is-wrap${fit}`, role: 'radiogroup' }, options.map((o) => {
        const r = el('input', { type: 'radio', name, value: o.key, checked: o.key === value });
        r.addEventListener('change', () => onChange(o.key));
        return el('label', {}, [r, el('span', { text: o.label })]);
    }));
}

/**
 * Open a sheet. Returns { body, say(text, ok), close, setSub(text) }.
 * Escape and a tap outside close it; focus goes back where it was.
 */
/**
 * A bottom sheet. For a form give `save: { text, onSave }` (and `onDelete` where deleting is
 * allowed): ✕ / 🗑 / Save then sit in the head, always on top, and closing after a change
 * asks "Save your changes?" (owner, 7 Dec 2026). onSave must close the sheet when it worked.
 */
/**
 * The popup's head picture: the same 3D picture as its tile on Menu / Stock when there is one
 * (owner, 19 Dec 2026: one logo for one thing everywhere), else the line icon.
 */
function headTile(ic) {
    if (ic === 'plus' || !has3d(ic)) return el('span', { class: 'tt-tile is-head' }, [icon(ic)]);
    const s = el('span', { class: 'tt-tile is-head is-3d', 'aria-hidden': 'true' });
    s.innerHTML = svg3d(ic, 30);
    return s;
}

export function openSheet({ title, sub = '', ic = 'list', onClose, save = null, onDelete = null, onBack = null } = {}) {
    const before = document.activeElement;
    const body = el('div', { class: 'tt-content' });
    const msg = el('div', { class: 'tt-msg', role: 'alert', hidden: true });
    const subEl = el('p', { text: sub });
    const scroller = el('div', { class: 'tt-body' }, [msg, body]);
    const titleId = `sh${Math.random().toString(36).slice(2, 8)}`;
    const closeBtn = el('button', { type: 'button', class: 'tt-icon-btn is-close', 'aria-label': 'Close' }, [icon('x')]);
    const delBtn = onDelete ? el('button', { type: 'button', class: 'tt-icon-btn is-del', 'aria-label': 'Delete', title: 'Delete' }, [icon('trash-2')]) : null;
    // save.head === false: no Save in the head (the form has its own big Save at the bottom), but closing
    // after a change still asks "Save your changes?" (Work details, owner pick B, 18 Dec 2026).
    const headSave = Boolean(save) && save.head !== false;
    const saveBtn = headSave ? el('button', { type: 'button', class: 'tt-head-save' }, [icon('check'), el('span', { text: save.text || 'Save' })]) : null;
    const dirtyEl = save ? el('small', { class: 'tt-dirty', hidden: true, text: '● Changes not saved' }) : null;
    const sheetEl = el('div', { class: `tt-sheet${headSave ? ' is-form' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, [
        el('div', { class: 'tt-head' }, [
            headSave ? closeBtn : headTile(ic),
            el('div', { class: 'tt-head-txt' }, [el('h2', { id: titleId, text: title }), subEl, dirtyEl]),
            delBtn,
            headSave ? saveBtn : closeBtn
        ]),
        scroller
    ]);
    const overlay = el('div', { class: 'tm-overlay tt-overlay' }, [sheetEl]);
    let snap = null;
    const dirty = () => Boolean(save) && snap !== null && formSnapshot(body) !== snap;
    const paintDirty = () => { if (dirtyEl) { const d = dirty(); dirtyEl.hidden = !d; subEl.hidden = d; } };
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.unsaved-overlay')) requestClose(); };
    function close() {
        releaseBack();
        overlay.remove();
        document.removeEventListener('keydown', onKey);
        try { before?.focus?.(); } catch { /* ignore */ }
        onClose?.();
    }
    function requestClose() {
        if (!dirty()) { close(); return; }
        askSaveChanges({ onSave: () => save.onSave?.(), onDiscard: close });
    }
    closeBtn.addEventListener('click', requestClose);
    saveBtn?.addEventListener('click', () => save.onSave?.());
    delBtn?.addEventListener('click', () => onDelete());
    overlay.addEventListener('click', (e) => { if (e.target === overlay) requestClose(); });
    document.addEventListener('keydown', onKey);
    // Phone back button: steps back inside the sheet when it can (onBack returns true), else closes it.
    const releaseBack = pushBack(() => { if (!onBack?.()) requestClose(); });
    body.addEventListener('input', paintDirty);
    body.addEventListener('change', paintDirty);
    document.body.appendChild(overlay);
    paintIcons();
    setTimeout(() => closeBtn.focus(), 50);
    // The form is filled in by the caller right after this returns.
    if (save) setTimeout(() => { snap = formSnapshot(body); paintDirty(); }, 0);
    const say = (text, ok = false) => {
        msg.hidden = !text;
        msg.className = `tt-msg${ok ? ' is-ok' : ''}`;
        msg.replaceChildren(...(text ? [icon(ok ? 'circle-check' : 'circle-alert'), el('span', { text })] : []));
        if (text) { scroller.scrollTo({ top: 0, behavior: 'smooth' }); paintIcons(); }
    };
    return { body, say, close, requestClose, setSub: (t) => { subEl.textContent = t; }, setHead: (t, pic) => { sheetEl.querySelector('.tt-head h2').textContent = t; sheetEl.querySelector('.tt-tile.is-head')?.replaceWith(headTile(pic)); }, scroller, isDirty: dirty };
}

/**
 * ✏️ Edit and 🗑 Delete on a saved row (owner, 19 Dec 2026: "every saved entry shows them").
 * Give only the ones this person may use; both are 44 px icon buttons.
 */
export function rowIcons({ onEdit = null, onDelete = null, what = 'entry' } = {}) {
    if (!onEdit && !onDelete) return null;
    return el('span', { class: 'tt-rowacts is-change' }, [
        onEdit ? el('button', { type: 'button', class: 'tt-icon-btn tt-ra-edit', 'aria-label': `Edit this ${what}`, title: 'Edit', onclick: (e) => { e.stopPropagation(); onEdit(e); } }, [icon('pencil')]) : null,
        onDelete ? el('button', { type: 'button', class: 'tt-icon-btn tt-ra-del', 'aria-label': `Delete this ${what}`, title: 'Delete', onclick: (e) => { e.stopPropagation(); onDelete(e); } }, [icon('trash-2')]) : null
    ]);
}

/**
 * A row that opens to show more (people, bits…).
 * icons: { edit: true, del: true, what } puts ✏️ / 🗑 on the row itself. They open the row and use
 * what is already inside it (its form, its red Delete button), so there is still one way to do each.
 * icons.onEdit: for a row whose Edit is another popup (vehicles).
 */
export function item({ avatar, title, subText, pill, bodyKids, cls = '', icons = null }) {
    const main = el('span', { class: 'tt-row-main' }, [el('strong', { text: title }), subText ? el('small', { text: subText }) : null]);
    if (!bodyKids) return el('div', { class: `tt-item ${cls}` }, [el('div', { class: 'tt-row is-static' }, [avatar, main, pill])]);
    const bodyEl = el('div', { class: 'tt-item-body', hidden: true });
    const row = el('button', { type: 'button', class: 'tt-row', 'aria-expanded': 'false' }, [
        avatar, main, pill, el('span', { class: 'tt-chev', 'aria-hidden': 'true' }, [icon('chevron-right')])
    ]);
    const setOpen = (open) => {
        if (open && !bodyEl.childNodes.length) { bodyEl.append(...[].concat(typeof bodyKids === 'function' ? bodyKids() : bodyKids).filter(Boolean)); paintIcons(); }
        bodyEl.hidden = !open;
        wrap.classList.toggle('is-open', open);
        row.setAttribute('aria-expanded', String(open));
    };
    const ra = icons ? rowIcons({
        what: icons.what || 'entry',
        onEdit: icons.onEdit || (icons.edit ? () => {
            setOpen(true);
            const f = bodyEl.querySelector('input:not([type=hidden]):not([readonly]):not([tabindex="-1"]), select, textarea');
            bodyEl.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
            setTimeout(() => f?.focus?.(), 60);
        } : null),
        onDelete: icons.del ? () => { setOpen(true); bodyEl.querySelector('.tt-btn.is-danger')?.click(); } : null
    }) : null;
    const wrap = el('div', { class: `tt-item ${cls}${ra ? ' has-icons' : ''}` }, [ra ? el('div', { class: 'tt-item-top' }, [row, ra]) : row, bodyEl]);
    row.addEventListener('click', () => setOpen(bodyEl.hidden));
    return wrap;
}

export const label = (text, count = null) => el('div', { class: 'tt-label' }, [el('span', { text }), count !== null ? el('span', { class: 'tt-count', text: String(count) }) : null]);
export const pill = (text, cls = '') => el('span', { class: `tt-pill ${cls}`, text });
export const avatar = (text, cls = '') => el('span', { class: `tt-avatar ${cls}`, 'aria-hidden': 'true', text: String(text || '?').trim().charAt(0).toUpperCase() || '?' });
