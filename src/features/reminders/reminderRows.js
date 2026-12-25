// Reminder cards as rows (owner, 24 Dec 2026): the same row on the Notifications page and in
// "Today's reminders". The cards stay as they are, out of sight (remindersBox.js); a tap on the row
// presses the card's own button, so every card keeps its own logic:
//   one paper                → its own popup (days, Papers, Renewed, Tomorrow)
//   a card that has "Later"  → a small popup: what it says, Later and its main button
//   a card with one button   → straight there
import { el, btn, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { has3d, svg3d } from '../../ui/icons3d.js';

const LATER_RE = /^(later|not now|hide|dismiss|tomorrow|skip)\b/i;
const ART = { paperDueCard: 'file-text', serviceDueCard: 'wrench', emiCard: 'landmark', payCard: 'indian-rupee', stockLowCard: 'cylinder', toolLifeCard: 'drill', hammerLifeCard: 'hammer', hammerServiceCard: 'hammer', dieselLowCard: 'fuel', workDueCard: 'clipboard-list', readingsCard: 'gauge', attendCard: 'calendar-check', storageCard: 'database-backup', unitSetupCard: 'rig' };

/** The card's own main button (not its Later). A card that is itself one button (Stock low, Work details) is its own. */
export function mainButton(card) {
    const inner = [...card.querySelectorAll('button')].find((b) => !LATER_RE.test((b.textContent || '').trim()));
    if (inner) return inner;
    return card.tagName === 'BUTTON' || card.getAttribute?.('role') === 'button' ? card : null;
}
const laterButton = (card) => [...card.querySelectorAll('button')].find((b) => LATER_RE.test((b.textContent || '').trim())) || null;

/**
 * What a card says when it has no row of its own (owner, 21 Dec 2026: rows only said "Reminder"). Cards
 * with a title use <strong> / <small>; the one-line cards keep it in .sh-bc-tx. (works on any element; tested)
 */
export function cardText(card) {
    const t = (q) => (card.querySelector(q)?.textContent || '').replace(/\s+/g, ' ').trim();
    let title = t('strong') || t('.sh-bc-tx');
    if (!title) {
        const c = card.cloneNode(true);
        c.querySelectorAll('[aria-hidden="true"], .sh-bc-go, button').forEach((x) => x.remove());
        title = (c.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return { title, sub: t('small') };
}
const commas = (s) => s.replace(/\s*·\s*/g, ', ');
export const rowOf = (card) => {
    if (card.ntRow) return card.ntRow;
    const { title, sub } = cardText(card);
    return { title: commas(title), sub: commas(sub), art: ART[card.id] || 'bell' };
};

export const pic = (art, px = 36) => { const s = el('span', { class: 'nr-pic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(has3d(art) ? art : 'bell', px); return s; };

/** One row: picture (r.pic: a ready one, e.g. a rig in its colour), title, a line under it, and at the end a chip, a time or an arrow. Not a button without onclick. */
export function rowEl(r, onclick = null) {
    const end = r.chip ? el('span', { class: `nr-chip${r.tone ? ` is-${r.tone}` : ''}`, text: r.chip })
        : r.time ? el('span', { class: 'nr-time', text: r.time })
            : r.arrow ? icon('chevron-right') : null;
    return el(onclick ? 'button' : 'div', { ...(onclick ? { type: 'button', onclick } : {}), class: `nr-row${r.tone === 'red' ? ' is-red' : ''}` }, [
        r.pic ? r.pic.cloneNode(true) : pic(r.art),
        el('span', { class: 'nr-tx' }, [
            el('strong', {}, [r.fresh ? el('i', { class: 'nr-new', role: 'img', 'aria-label': 'New' }) : null, r.title || 'Reminder']),
            r.sub ? el('small', { text: r.sub }) : null
        ]), end]);
}
export const rowBox = (rows, cls = '') => el('div', { class: `nr-box${cls ? ` ${cls}` : ''}` }, rows);

/** The row of a card, ready to tap. before() runs first (the popup closes itself). */
export function cardRow(c, before = null) {
    return rowEl({ ...rowOf(c.el), fresh: c.fresh }, () => { before?.(); tapCard(c.el); });
}

export function tapCard(card) {
    const r = rowOf(card);
    if (r.go) return r.go();
    if (laterButton(card)) return openReminder(card, r);
    return mainButton(card)?.click();
}

function openReminder(card, r) {
    const main = mainButton(card);
    const sheet = openSheet({ title: r.title, sub: r.list ? r.why || '' : r.sub, ic: 'bell' });
    const box = sheet.body.closest('.tt-sheet');
    box?.classList.add('nr-sheet');
    const head = box?.querySelector('.tt-head .tt-tile.is-head');
    if (head) { head.innerHTML = svg3d(has3d(r.art) ? r.art : 'bell', 30); head.classList.add('is-3d'); }
    const press = (b) => () => { sheet.close(); b.click(); };
    const lines = [...card.querySelectorAll('small')].map((x) => x.textContent.trim()).filter(Boolean);
    sheet.body.replaceChildren(
        r.list ? rowBox(r.list.map((x) => rowEl(x, x.go ? () => { sheet.close(); x.go(); } : main ? press(main) : null)))
            : el('div', { class: 'nr-say' }, lines.map((t) => el('p', { text: t }))),
        el('div', { class: 'nr-acts' }, [
            btn('Later', { onclick: press(laterButton(card)) }),
            main ? btn((main.textContent || 'Open').trim(), { kind: 'pri', onclick: press(main) }) : null
        ])
    );
    paintIcons();
    return sheet;
}
