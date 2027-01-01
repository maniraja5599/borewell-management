// Small shared parts of the booking pages (canvas boards 18 to 20, 25 Dec 2026): chips, date chip, rig picture, one row, live popup.
import { STORAGE_KEYS } from '../../data/storage.js';
import { el, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { has3d, svg3d } from '../../ui/icons3d.js';
import { rigSlot } from '../../ui/rigArt.js';
import { rigById } from '../../cloud/access.js';
import { dialMobile } from '../../core/phone.js';
import { noteError } from '../../cloud/errorLog.js';
import { todayYmd } from '../workers/workersMath.js';
import { advanceOf, dayText, isBilled, isKept, isRunning, lineOf, nameOf, titleOf } from './bookingMath.js';
import { hasBillFor, shownRig } from './bookingStore.js';

export const inr = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`; };
export const art = (name, size = 38) => { const s = el('span', { class: 'bk-art', 'aria-hidden': 'true' }); if (has3d(name)) s.innerHTML = svg3d(name, size); return s; };
export const rigName = (id) => rigById(id)?.name || '';
/** The rig in its own colour; "?" in a dashed box while no rig is chosen. */
export const rigPic = (id, size = 40) => (id ? rigSlot('bk-art', id, size) : el('span', { class: 'bk-norig', 'aria-hidden': 'true', style: `width:${size}px;height:${size}px`, text: '?' }));

/** One choice among chips. options: [{ key, label }] */
export function chips(label, options, value, onPick, cls = '') {
    return el('div', { class: `bk-chips ${cls}`, role: 'radiogroup', 'aria-label': label }, options.map((o) => el('button', {
        type: 'button', role: 'radio', class: `bk-chip${o.key === value ? ' is-on' : ''}`, 'aria-checked': String(o.key === value), 'data-key': String(o.key), text: o.label, onclick: () => onPick(o.key)
    })));
}
/** A chip that opens the phone's calendar. The date box lies over the chip, so a tap anywhere on it works on every phone. */
export function dateChip(id, { value, text, on = false, max = null, label, onPick }) {
    const box = el('input', { type: 'date', id, value: value || '', max, 'aria-label': label });
    box.addEventListener('change', () => { if (box.value) onPick(box.value); });
    return el('label', { class: `bk-chip is-date${on ? ' is-on' : ''}` }, [icon('calendar'), el('span', { text }), box]);
}
export const group = (label, kids) => el('div', { class: 'bk-group' }, [el('span', { class: 'bk-lab', text: label }), ...[].concat(kids)]);
export const card = (kids, cls = '') => el('div', { class: `bk-card ${cls}` }, kids);
export const wide = (text, onclick, { cls = '', id = null, href = null } = {}) => (href
    ? el('a', { class: `bk-btn ${cls}`, id, href, target: '_blank', rel: 'noopener', text, onclick })
    : el('button', { type: 'button', class: `bk-btn ${cls}`, id, text, onclick }));
export const warnLine = (text) => el('p', { class: 'bk-warn' }, [icon('triangle-alert'), el('span', { text })]);

/** A line icon on a small coloured tile: is-good, is-bad, is-up or is-plain. */
export const tile = (name, tone) => el('i', { class: `bk-tile is-${tone}`, 'aria-hidden': 'true' }, [icon(name)]);
/** The times of a day, one line each with its icon (owner's pick A, 27 Dec 2026): under the month and on the full day. */
export const timeLines = (t, { nalla = true, rahu = true } = {}) => {
    const line = (pic, tone, name, list) => el('div', { class: 'bk-time' }, [tile(pic, tone), el('div', {}, [el('strong', { text: name }), el('p', {}, list.map((x) => el('b', { class: `is-${tone}`, text: x })))])]);
    return el('div', { class: 'bk-timelist' }, [
        ...(nalla ? [line('sun', 'good', 'Nalla Neram', t.nalla), line('sparkles', 'good', 'Gowri Nalla Neram', t.gowri)] : []),
        ...(rahu ? [line('ban', 'bad', 'Rahu Kalam', [t.rahu]), line('hourglass', 'bad', 'Yamagandam', [t.yama])] : [])
    ]);
};
/** Keel Nokku = arrow down, Mel Nokku = arrow up (owner, 27 Dec 2026). */
export const nokkuLines = (keel, mel) => [[keel, 'arrow-down', 'good', 'Keel Nokku day'], [mel, 'arrow-up', 'up', 'Mel Nokku day']].filter(([x]) => x)
    .map(([x, pic, tone, name]) => el('div', { class: 'bk-fact' }, [tile(pic, tone), el('span', {}, [el('strong', { text: name }), el('small', { text: x.text })])]));

export const callBtn = (b) => {
    const tel = dialMobile(b?.phone || b?.agent?.phone);
    return tel ? el('a', { class: 'bk-call', href: `tel:${tel}`, 'aria-label': `Call ${b.phone ? nameOf(b) : b.agent.name}`, onclick: (e) => e.stopPropagation() }, [icon('phone')]) : null;
};
/** "Drilling now", "Advance ₹5,000", "Bill made". */
function tags(app, b) {
    const t = (text, cls) => el('span', { class: `bk-tag ${cls}`, text });
    const adv = advanceOf(b);
    const billed = isBilled(b, hasBillFor(app));
    return [
        b.status === 'cancelled' ? t(isKept(b) ? `Cancelled, ${inr(adv)} kept` : 'Cancelled', 'is-off') : null,
        billed ? t('Bill made', 'is-now') : b.startedAt && b.status !== 'cancelled' ? t(isRunning(b) ? 'Drilling now' : 'Finished, no bill yet', 'is-now') : null,
        adv > 0 && !billed && b.status !== 'cancelled' ? t(`Advance ${inr(adv)}`, 'is-adv') : null
    ].filter(Boolean);
}
/** One booking in a list. withDay: the day is told in the row (Bill made, search). */
export function bookRow(app, b, { onOpen, withDay = false, multi = true } = {}) {
    const tg = tags(app, b);
    const line = [withDay && b.date ? dayText(b.date, todayYmd()) : '', multi || b.rigId ? lineOf(b, rigName(b.rigId)) : lineOf(b).replace(/^No rig yet, /, ''), b.agent?.name && b.name ? `by ${b.agent.name}` : ''].filter(Boolean).join(', ');
    return el('div', { class: 'bk-row', 'data-id': b.id }, [
        el('button', { type: 'button', class: 'bk-row-b', onclick: () => onOpen(b) }, [
            rigPic(shownRig(b)),
            el('span', { class: 'bk-row-tx' }, [el('strong', { text: titleOf(b) }), el('small', { text: line }), tg.length ? el('span', { class: 'bk-tags' }, tg) : null])
        ]),
        callBtn(b)
    ]);
}

const EVENTS = ['drillrig:bookings-changed', 'drillrig:history-changed'];
/** A popup that draws itself again when a booking changed, here or on another phone. */
export function liveSheet(opts, draw) {
    let queued = false;
    const again = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; if (!sheet.body.isConnected) return; try { draw(); paintIcons(); } catch (e) { console.warn('[bookings]', e); noteError(e, 'bookings'); } });
    };
    const saved = (e) => { if ([STORAGE_KEYS.bookings, STORAGE_KEYS.history].includes(e.detail?.key)) again(); };
    const sheet = openSheet({ ...opts, onClose: () => { EVENTS.forEach((n) => window.removeEventListener(n, again)); window.removeEventListener('drillrig:saved', saved); opts.onClose?.(); } });
    EVENTS.forEach((n) => window.addEventListener(n, again));
    window.addEventListener('drillrig:saved', saved);
    return sheet;
}
