// New Bill on a computer: form on the left, the live bill on the right (owner's pick A, 9 Dec 2026).
//
// Only on wide screens (desktop.css shows #deskBillPanel from 1200 px). The paper on the right is a
// read-only COPY of the real bill paper (#printableBillCard) that the app already fills on every
// change, so it can never show other numbers than the saved bill. Ids are stripped from the copy.
// "Preview & Save" clicks the existing #openBillPreviewBtn, so saving works exactly as before.

import { cloneDrawn } from '../../ui/clonePaper.js';

const $ = (id) => document.getElementById(id);
const r = (n) => Math.round(Number(n) || 0);
const WIDE = '(min-width: 1200px)';
const PAPER_W = 680; // the same as .dbp-copy in desktop.css

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
}

export function initDeskBill(app) {
    const tab = $('tab-bill');
    const card = $('printableBillCard');
    if (!app || !tab || !card || $('deskBillPanel')) return;
    const mq = window.matchMedia(WIDE);

    const panel = el('aside', 'dbp');
    panel.id = 'deskBillPanel';
    panel.setAttribute('aria-label', 'Live bill');

    const head = el('div', 'dbp-head');
    const kicker = el('span', 'dbp-kicker', 'Live bill · updates as you type');
    const no = el('span', 'dbp-no');
    head.append(kicker, no);

    const sum = el('div', 'dbp-sum');
    const sumTop = el('div', 'dbp-sum-top');
    const sumLbl = el('span', 'dbp-sum-lbl', 'Bill total');
    const sumAmt = el('strong', 'dbp-sum-amt', '₹0');
    sumTop.append(sumLbl, sumAmt);
    const sumRow = el('div', 'dbp-sum-row');
    const adv = el('span', 'dbp-adv');
    const bal = el('span', 'dbp-bal');
    sumRow.append(adv, bal);
    sum.append(sumTop, sumRow);

    const paperBox = el('div', 'dbp-paper');
    const empty = el('div', 'dbp-empty');
    empty.append(el('strong', '', 'Your bill shows here'), el('span', '', 'Pick the customer and type the depth. Every line appears here as you type.'));

    const save = el('button', 'dbp-save', 'Preview & Save Bill');
    save.type = 'button';
    save.addEventListener('click', () => $('openBillPreviewBtn')?.click());

    panel.append(head, sum, empty, paperBox, save);
    // The panel is pinned to the screen (position: fixed); this empty slot holds its column in the
    // grid, and the panel takes the slot's left edge and width.
    const slot = el('div', 'dbp-slot');
    slot.setAttribute('aria-hidden', 'true');
    tab.append(slot, panel);
    // The header on top grew (bill summary box, 147 px on a computer): start the panel just under it,
    // whatever its height, so the total at the top of the panel is never hidden behind it.
    const header = document.getElementById('appTopHeaderWrap') || document.querySelector('.app-header');
    const place = () => {
        const b = slot.getBoundingClientRect();
        if (b.width > 0) { panel.style.left = `${Math.round(b.left)}px`; panel.style.width = `${Math.round(b.width)}px`; }
        let top = 12;
        if (header && /sticky|fixed/.test(getComputedStyle(header).position)) {
            const hb = header.getBoundingClientRect().bottom;
            if (hb > 0) top = Math.round(hb) + 12;
        }
        panel.style.top = `${top}px`;
        panel.style.maxHeight = `${Math.max(240, window.innerHeight - top - 16)}px`;
    };

    const fit = () => {
        const copy = paperBox.firstElementChild;
        if (!copy) return;
        // The width is known (desktop.css), so nothing is measured: inside the ResizeObserver, Chrome still gave the
        // small width after the zoom was taken off, and every second change of the bill cut its right side (24 Dec 2026).
        const room = paperBox.clientWidth;
        const zoom = room > 0 && room < PAPER_W ? String(room / PAPER_W) : '';
        if (copy.style.zoom !== zoom) copy.style.zoom = zoom;
    };

    const paint = () => {
        const on = mq.matches && tab.classList.contains('active') && !app.isSavedBillReadOnly;
        document.documentElement.classList.toggle('desk-bill-on', on);
        panel.hidden = !on;
        slot.hidden = !on;
        if (!on) return;
        place();
        const res = app.lastResult;
        const has = Boolean(res && r(res.grandTotal) > 0);
        const billNo = String($('billNoInput')?.value || '').trim();
        no.textContent = billNo ? `#${billNo}` : '';
        sumAmt.textContent = app.formatINR(has ? res.grandTotal : 0);
        const advance = has ? r(res.advancePaidAmount) : 0;
        adv.textContent = advance > 0 ? `Advance ${app.formatINR(advance)}` : 'No advance yet';
        bal.textContent = has ? (r(res.balancePayable) > 0 ? `Balance ${app.formatINR(res.balancePayable)}` : 'Fully paid') : '';
        bal.classList.toggle('is-due', has && r(res.balancePayable) > 0);
        empty.hidden = has;
        paperBox.hidden = !has;
        save.disabled = !has;
        if (!has) { paperBox.replaceChildren(); return; }
        const copy = cloneDrawn(card);
        copy.removeAttribute('id');
        copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
        copy.querySelectorAll('button, a, input, select, textarea').forEach((n) => { n.setAttribute('tabindex', '-1'); });
        copy.setAttribute('aria-hidden', 'true');
        copy.classList.add('dbp-copy');
        paperBox.replaceChildren(copy);
        fit();
    };

    let queued = false;
    const later = () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; try { paint(); } catch (e) { console.warn('[deskBill]', e); } });
    };
    for (const name of ['calculateAndRender', 'switchTab', 'updateSavedBillViewModeUI']) {
        const orig = app[name]?.bind(app);
        if (!orig) continue;
        app[name] = (...args) => { const out = orig(...args); later(); return out; };
    }
    new MutationObserver(later).observe(card, { childList: true, subtree: true, characterData: true, attributes: true });
    new MutationObserver(later).observe(tab, { attributes: true, attributeFilter: ['class'] });
    mq.addEventListener?.('change', later);
    window.addEventListener('resize', later);
    // Any size change (window, side menu, scrollbar, header, the column itself) moves the panel and
    // fits the paper again; window 'resize' alone missed some and left the panel over the form.
    if (typeof ResizeObserver === 'function') {
        const keep = () => {
            if (panel.hidden) return;
            place();
            fit();
        };
        const ro = new ResizeObserver(keep);
        [document.documentElement, tab, slot, paperBox, header].forEach((n) => n && ro.observe(n));
    }
    later();
}
