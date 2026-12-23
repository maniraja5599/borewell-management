// The one ledger look (owner, 22 Dec 2026, canvas "Rigs, staff and dealers"): staff and dealers use the
// same parts — big balance box, three totals, "2026 · Change" line, rows with the balance after each,
// a small row of buttons at the bottom, and "Share as picture".
import { el, btn, openSheet, input } from './sheet.js';
import { icon, paintIcons } from './icon.js';

export const inr = (n) => { const v = Math.round(Number(n) || 0); return `${v < 0 ? '−' : ''}₹${Math.abs(v).toLocaleString('en-IN')}`; };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = (ym) => `${MONTHS[Number(String(ym).slice(5, 7)) - 1] || ''} ${String(ym).slice(0, 4)}`.trim();
/** "21 Dec" ('' when the day is not known). */
export const dayMon = (ymd) => (/^\d{4}-\d{2}-\d{2}/.test(String(ymd || '')) ? `${Number(ymd.slice(8, 10))} ${MONTHS[Number(ymd.slice(5, 7)) - 1]?.slice(0, 3) || ''}` : '');
/** "15 to 21 Dec" · "29 Nov to 5 Dec" · "21 Dec". */
export function dayRange(from, to) {
    if (from === to) return dayMon(to);
    return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8, 10))} to ${dayMon(to)}` : `${dayMon(from)} to ${dayMon(to)}`;
}

/** tone: 'owe' (orange) | 'ok' (green) | '' (grey). */
export const bigBox = ({ label, amount, hint = '', tone = '' }) => el('div', { class: `lg-big${tone ? ` is-${tone}` : ''}` }, [
    el('small', { text: label }), el('strong', { text: amount }), hint ? el('span', { text: hint }) : null
]);

/** Totals side by side: [[label, value, tone]]. */
export const totals = (list) => el('div', { class: 'lg-tot' }, list.map(([k, v, tone]) => el('div', {}, [el('small', { text: k }), el('strong', { class: `${tone ? `is-${tone}` : ''}${String(v).length > 9 ? ' is-long' : ''}`, text: v })])));

/** "December 2026 … Change month". */
export const periodLine = (text, linkText, onclick) => el('div', { class: 'lg-period' }, [
    el('span', { text }), onclick ? el('button', { type: 'button', text: linkText, onclick }) : null
]);

/** One line. more = () => [elements] opened by a tap (Delete, details). */
export function ledgerRow({ when, title, sub = '', amount, tone = '', after = '', more = null, cls = '' }) {
    const row = el(more ? 'button' : 'div', { type: more ? 'button' : undefined, class: `lg-row${cls ? ` ${cls}` : ''}`, 'aria-expanded': more ? 'false' : undefined }, [
        el('span', { class: 'lg-when', text: when }),
        el('span', { class: 'lg-what' }, [el('strong', { text: title }), sub ? el('small', { text: sub }) : null]),
        el('span', { class: 'lg-amt' }, [el('strong', { class: tone ? `is-${tone}` : '', text: amount }), after ? el('small', { text: after }) : null])
    ]);
    if (!more) return [row];
    const box = el('div', { class: 'lg-more', hidden: true });
    row.addEventListener('click', () => {
        if (box.hidden && !box.childNodes.length) { box.append(...more().filter(Boolean)); paintIcons(); }
        box.hidden = !box.hidden;
        row.setAttribute('aria-expanded', String(!box.hidden));
    });
    return [row, box];
}

/** A card of rows, 60 at a time: a shop or a person with thousands of lines opens as fast as one with ten. */
export function ledgerList(lines, toRow, { step = 60, empty = 'Nothing here yet.' } = {}) {
    if (!lines.length) return el('p', { class: 'tt-empty', text: empty });
    const card = el('div', { class: 'lg-list' });
    let shown = 0;
    const more = el('button', { type: 'button', class: 'lg-next', onclick: () => add() });
    const add = () => {
        more.remove();
        card.append(...lines.slice(shown, shown + step).flatMap(toRow));
        shown = Math.min(lines.length, shown + step);
        if (shown < lines.length) { more.textContent = `Show ${Math.min(step, lines.length - shown)} more · ${lines.length - shown} left`; card.append(more); }
        paintIcons();
    };
    add();
    return card;
}

/** Small buttons in a row at the bottom: [{ text, onclick, href }]. */
export const footActs = (list) => el('div', { class: 'lg-foot' }, list.filter(Boolean).map((a) => (a.href
    ? el('a', { class: 'tt-btn', href: a.href, target: a.blank ? '_blank' : undefined, rel: a.blank ? 'noopener' : undefined }, [el('span', { text: a.text })])
    : btn(a.text, { onclick: a.onclick }))));

/** Choose one from a list popup (months, years, shops). options: [{ key, label, sub, end, pic, group }]. */
export function pickFrom({ title, sub = '', ic = 'list', options, value, onPick, find = '', extra = null }) {
    const sheet = openSheet({ title, sub, ic });
    const list = el('div', { class: 'tt-card tt-picks', role: 'radiogroup', 'aria-label': title });
    const none = el('p', { class: 'tt-empty', text: 'Nothing with this name.', hidden: options.length > 0 });
    const STEP = 60;
    let q = '';
    let max = STEP;
    const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
    const all = options.map((o) => ({ o, text: norm(`${o.label} ${o.sub || ''} ${o.find || ''}`) }));
    const paint = () => {
        const hit = all.filter((x) => x.text.includes(q));
        const grouped = new Set(hit.map(({ o }) => o.group || '')).size > 1; // heads only when they tell something
        list.replaceChildren(...hit.slice(0, max).flatMap(({ o }, i) => [grouped && o.group && o.group !== hit[i - 1]?.o.group ? el('span', { class: 'lg-group', text: o.group }) : null, el('button', { type: 'button', class: `tt-pick${o.key === value ? ' is-on' : ''}`, role: 'radio', 'aria-checked': String(o.key === value), onclick: () => { sheet.close(); onPick(o.key); } }, [
            o.pic || null,
            el('span', { class: 'tt-row-main' }, [el('strong', { text: o.label }), o.sub ? el('small', { text: o.sub }) : null]),
            o.end || null,
            el('span', { class: 'tt-pick-mark', 'aria-hidden': 'true' }, [icon('check')])
        ])]).filter(Boolean), hit.length > max ? el('button', { type: 'button', class: 'lg-next', text: `Show more · ${hit.length - max} left`, onclick: () => { max += STEP; paint(); } }) : '');
        list.hidden = !hit.length;
        none.hidden = hit.length > 0;
        paintIcons();
    };
    const search = find && options.length >= 7 ? input(`lgFind${Math.random().toString(36).slice(2, 7)}`, { type: 'search', placeholder: find, 'aria-label': find }) : null;
    search?.addEventListener('input', () => { q = norm(search.value); max = STEP; paint(); });
    sheet.body.append(...[extra ? extra(sheet) : null, search, list, none].filter(Boolean));
    paint();
    sheet.scroller.scrollTop = 0;
    return sheet;
}

/** One line "Murugan ▾" that opens pickFrom(): for a choice of many (people, dealers). Same look as the rig picker. */
export const pickLine = (id, { text, title, ...list }) => el('button', {
    type: 'button', class: 'rp-line', id, 'aria-haspopup': 'dialog', 'aria-label': `${title} ${text}`, onclick: () => pickFrom({ title, ...list })
}, [el('strong', { text }), icon('chevron-down')]);

/** The ledger as a picture (WhatsApp it): `card` is drawn off screen, shared or saved. */
export async function sharePicture(app, sheet, card, fileName, title) {
    if (typeof html2canvas === 'undefined') { sheet.say('Picture maker not loaded yet. Check the internet and try again.'); return; }
    const host = el('div', { class: 'sp-share-host' }, [card]);
    document.body.appendChild(host);
    try {
        // eslint-disable-next-line no-undef
        const canvas = await html2canvas(card, { scale: 2, backgroundColor: '#ffffff', logging: false });
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        const file = blob ? new File([blob], fileName, { type: 'image/png' }) : null;
        if (file && navigator.canShare?.({ files: [file] })) {
            try { await navigator.share({ files: [file], title }); } catch { /* closed */ }
        } else if (blob) {
            const a = el('a', { href: URL.createObjectURL(blob), download: fileName });
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 60000);
            app?.showToast?.('Picture saved');
        } else sheet.say('Could not make the picture. Try again.');
    } catch {
        sheet.say('Could not make the picture. Try again.');
    } finally { host.remove(); }
}

/** The card for sharePicture: company, name, balance box, last lines. */
export const shareCard = ({ company, name, box, rows, note = '' }) => el('div', { class: 'sp-share' }, [
    el('div', { class: 'sp-share-h' }, [el('strong', { text: company || 'Account' }), el('span', { text: name })]),
    box, el('div', { class: 'lg-list' }, rows), note ? el('p', { class: 'ca-note', text: note }) : null
]);
export const SHARE_LINES = 40;
