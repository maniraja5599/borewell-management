// "Bill look" in the Menu (owner, 25 Dec 2026): the business's own bill changes at a tap, 8 designs and 8 colours.
// The only editor of brand.billLook / brand.billColor. Old bills open in the new look too; no amount changes.
import { isOwnerOrLocal } from '../../cloud/access.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { el, openSheet } from '../../ui/sheet.js';
import { buildSavedBillPaper } from '../history/savedBillPaper.js';
import { sampleBill, samplePdfItem } from '../onboarding/sampleBill.js';
import { COLORS, LOOKS, lookOf, paintLook } from './billLook.js';

/** The newest final bill, else the sample. */
function billToShow(app) {
    const real = (app.history || []).filter((b) => b?.snapshot?.docType === 'INVOICE' && Number(b.snapshot.grandTotal) > 0)
        .sort((a, b) => String(b.billDate || b.createdAt || '').localeCompare(String(a.billDate || a.createdAt || '')))[0];
    return real || samplePdfItem(app, sampleBill(app.rates || {}));
}

export function openBillLook(app) {
    if (!isOwnerOrLocal()) { app?.showToast?.('Only the owner can change how the bill looks.'); return null; }
    const now = lookOf(app.brand);
    const pick = { billLook: now.look, billColor: now.own ? now.color : '' };
    const mark = el('input', { type: 'hidden', id: 'blPick', value: '' }); // closing after a change asks "Save your changes?"
    const sheet = openSheet({
        title: 'Bill look', sub: 'Tap a design and a colour', ic: 'bill-look',
        save: {
            onSave: () => {
                Object.assign(app.brand, pick);
                app.saveToStorage(STORAGE_KEYS.brand, app.brand);
                app.applyBrandToUI?.();
                app.renderMenuTiles?.();
                sheet.close();
                app.showToast?.('✅ All your bills have this look now');
            }
        }
    });
    sheet.body.closest('.tt-sheet').classList.add('bl-sheet');
    const paper = buildSavedBillPaper(app, billToShow(app));
    const a4 = el('div', { class: 'pdf-a4-export-sheet' }, [paper]); // the same page as the PDF
    const frame = el('div', { class: 'bl-paper', role: 'img', 'aria-label': 'Your bill in this look' }, [a4]);
    const view = el('div', { class: 'bl-view', tabindex: '0', 'aria-label': 'Your bill' }, [frame]);
    const fit = () => {
        const w = Math.min(600, view.clientWidth - 24);
        if (w <= 0) return;
        a4.style.transform = `scale(${w / 600})`;
        frame.style.width = `${w}px`;
        frame.style.height = `${Math.ceil(a4.offsetHeight * w / 600)}px`;
    };
    const row = (cls, name, list, key, inside) => el('div', { class: cls, role: 'group', 'aria-label': name }, list.map((x) => {
        const b = el('button', { type: 'button', 'data-key': x.key, 'aria-label': x.label, onclick: () => { pick[key] = x.key; paint(true); } }, [inside(x)]);
        return b;
    }));
    const looks = row('bl-looks', 'Design', LOOKS, 'billLook', (x) => el('span', { text: x.label }));
    const colors = row('bl-colors', 'Colour', COLORS, 'billColor', (x) => { const i = el('i', {}); i.style.background = x.c[0]; return i; });
    function paint(changed = false) {
        const s = lookOf({ ...app.brand, ...pick });
        for (const [box, on] of [[looks, s.look], [colors, s.color]]) for (const b of box.children) { b.classList.toggle('is-on', b.dataset.key === on); b.setAttribute('aria-pressed', String(b.dataset.key === on)); }
        paintLook(paper, { ...app.brand, ...pick });
        fit();
        if (changed) { mark.value = `${pick.billLook}/${pick.billColor}`; mark.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    sheet.body.append(view, el('div', { class: 'bl-pick' }, [looks, colors, mark]));
    paint();
    requestAnimationFrame(fit);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(view); // turned or a wider window
    return sheet;
}
