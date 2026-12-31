// New Bill step 3 · "Before you save" card (owner, 21 Dec 2026, canvas F12 / F13 / F14):
// four same-looking rows, one under the other — Discount, Advance received, GST, Note on the bill.
// Empty rows say "Add ›"; filled rows show the amount (or the note) and ✕ to clear.
// Each row writes into the bill's own box (#discountAmount, #advancePaidAmount, #gstEnabledToggle,
// #billCustomNoteInput): one editor per value. Discount and Advance open the keypad box (drillPad).
import { icon, paintIcons } from '../../ui/icon.js';
import { gstLines, posText } from '../../core/gstTax.js';
import { hasBusinessGstin, openPlaceOfSupplySheet } from './gstGate.js';

const $ = (id) => document.getElementById(id);
const rupee = (n) => '₹' + Math.round(Math.abs(Number(n) || 0)).toLocaleString('en-IN');
const num = (id) => parseFloat($(id)?.value) || 0;
const PAID_BY = { cash: 'Cash', upi: 'UPI', bank: 'Bank' };

/** What one row shows, from the box values (pure: tested). */
export function rowLook(kind, v) {
    switch (kind) {
        case 'discount': return v.amount > 0 ? { value: `− ${rupee(v.amount)}`, sub: 'Less from the bill', clear: true } : { add: true };
        case 'advance':
            if (v.locked) return { value: `− ${rupee(v.amount)}`, sub: 'Change it in Payments ›', clear: false };
            return v.amount > 0 ? { value: `− ${rupee(v.amount)}`, sub: PAID_BY[v.paidBy] || 'Cash', clear: true } : { add: true };
        case 'note': return v.text ? { sub: v.text, edit: true } : { add: true };
        default: return {};
    }
}

function el(tag, cls, kids = []) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const k of kids) if (k) e.append(k);
    return e;
}

export function initBeforeSave(app) {
    const bar = $('proceedToPreviewBar');
    if (typeof document === 'undefined' || !app || !bar || $('nbBeforeSave')) return;
    const card = el('section', 'nb-bs');
    card.id = 'nbBeforeSave';
    card.setAttribute('aria-label', 'Before you save');
    const head = el('h3', 'nb-bs-head');
    head.textContent = 'Before you save';
    card.append(head);

    const rows = {};
    const makeRow = (kind, label, ic) => {
        const row = el('div', 'nb-bs-row');
        row.dataset.row = kind;
        const open = el('button', 'nb-bs-open');
        open.type = 'button';
        const tile = el('span', 'nb-bs-ic', [icon(ic, 'icon-sm')]);
        const name = el('span', 'nb-bs-name');
        name.textContent = label;
        const sub = el('small', 'nb-bs-sub');
        const main = el('span', 'nb-bs-main', [name, sub]);
        const right = el('span', 'nb-bs-right');
        open.append(tile, main, right);
        const x = el('button', 'nb-bs-x');
        x.type = 'button';
        x.textContent = '✕';
        x.setAttribute('aria-label', `Clear ${label.toLowerCase()}`);
        row.append(open, x);
        card.append(row);
        rows[kind] = { row, open, name, sub, right, x };
        return rows[kind];
    };
    const disc = makeRow('discount', 'Discount', 'tag');
    const adv = makeRow('advance', 'Advance received', 'hand-coins');
    const gst = makeRow('gst', 'GST 18%', 'percent');
    // GST bills: where the bore is (place of supply). Shown only while GST is on.
    const pos = makeRow('pos', 'Place of supply', 'map-pin');
    pos.x.remove();
    pos.open.addEventListener('click', () => openPlaceOfSupplySheet(app));
    const note = makeRow('note', 'Note on the bill', 'file-pen-line');
    // Only for an old bill that still has old extra charges (collar / transport / custom): opens their box.
    const old = makeRow('extras', 'Old extra charges', 'package');
    old.x.remove();
    old.open.addEventListener('click', () => {
        const dr = $('extraChargesDrawer');
        if (!dr) return;
        dr.style.display = dr.style.display === 'none' ? 'block' : 'none';
        if (dr.style.display !== 'none') setTimeout(() => dr.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    });
    $('advancePaidAmount')?.closest('.field-group')?.classList.add('ad-adv-group');
    $('discountAmount')?.closest('.field-group')?.classList.add('ad-disc-group');
    gst.x.remove();
    const sw = el('span', 'nb-bs-switch', [el('span', 'nb-bs-knob')]);
    gst.right.append(sw);
    gst.open.setAttribute('role', 'switch');
    note.x.remove();
    card.append(old.row); // last, under the note

    const setBox = (id, v) => {
        const b = $(id);
        if (!b) return;
        b.value = v;
        b.dispatchEvent(new Event('input', { bubbles: true }));
        b.dispatchEvent(new Event('change', { bubbles: true }));
    };
    disc.open.addEventListener('click', () => app.openDrillPad?.('discountAmount'));
    disc.x.addEventListener('click', () => { setBox('discountAmount', ''); paint(); });
    adv.open.addEventListener('click', () => {
        const box = $('advancePaidAmount');
        if (box?.readOnly) { $('advanceLockedHint')?.click(); return; } // more payments: they change in Payments
        app.openDrillPad?.('advancePaidAmount');
    });
    adv.x.addEventListener('click', () => { setBox('advancePaidAmount', ''); const by = $('advancePaidBy'); if (by) by.value = 'cash'; paint(); });
    gst.open.addEventListener('click', () => { $('gstEnabledToggle')?.click(); setTimeout(paint, 0); });
    note.open.addEventListener('click', () => {
        const dr = $('billNotesDrawer');
        if (dr && dr.style.display === 'none') $('billNotesToggleBtn')?.click();
        setTimeout(() => { const t = $('billCustomNoteInput'); t?.scrollIntoView({ behavior: 'smooth', block: 'center' }); t?.focus(); }, 80);
    });

    // Under the bill boxes and the other items, above GSTIN / the note box and Preview & Save.
    const gstRow = $('custGstInlineRow');
    (gstRow || bar).before(card);
    // Client GSTIN box sits right under the GST switch, inside the card (owner 21 Dec 2026: "match our UI").
    if (gstRow) { gst.row.after(gstRow); gstRow.classList.add('nb-bs-gstin'); }
    (gstRow || gst.row).after(pos.row);
    paintIcons();

    const fill = (r, look) => {
        r.row.classList.toggle('is-set', !look.add);
        r.sub.textContent = look.sub || '';
        r.sub.hidden = !look.sub;
        r.right.replaceChildren();
        if (look.add) {
            const t = el('span', 'nb-bs-add');
            t.textContent = 'Add';
            r.right.append(t, icon('chevron-right', 'icon-xs nb-bs-chev'));
        } else if (look.edit) {
            const t = el('span', 'nb-bs-add');
            t.textContent = 'Edit';
            r.right.append(t, icon('chevron-right', 'icon-xs nb-bs-chev'));
        } else {
            const t = el('strong', 'nb-bs-val');
            t.textContent = look.value || '';
            r.right.append(t);
        }
        if (r.x.isConnected || r.x.parentNode) r.x.hidden = !look.clear;
    };

    function paint() {
        const formShown = $('progCasingSection')?.style.display !== 'none' && $('totalDepth')?.offsetParent !== null;
        card.style.display = getComputedStyle(bar).display === 'none' || !formShown ? 'none' : '';
        const advBox = $('advancePaidAmount');
        fill(disc, rowLook('discount', { amount: num('discountAmount') }));
        fill(adv, rowLook('advance', { amount: num('advancePaidAmount'), paidBy: $('advancePaidBy')?.value, locked: Boolean(advBox?.readOnly) && num('advancePaidAmount') > 0 }));
        const noteText = ($('billCustomNoteInput')?.value || '').trim();
        fill(note, rowLook('note', { text: noteText }));
        const legacy = Boolean($('extraChargesDrawer')?.classList.contains('has-legacy-extras'));
        old.row.hidden = !legacy;
        if (legacy) {
            const sum = num('collarCapCost') + num('transportSurveyCost') + num('customExtraAmount');
            fill(old, { value: rupee(sum) });
        } else if ($('extraChargesDrawer')) $('extraChargesDrawer').style.display = 'none';
        const on = Boolean($('gstEnabledToggle')?.checked);
        gst.name.textContent = `GST ${($('gstPillPercent')?.textContent || '18').trim()}%`;
        gst.row.classList.toggle('is-on', on);
        gst.open.setAttribute('aria-checked', String(on));
        // Under GST: the split (CGST + SGST, or IGST); off and no business GSTIN yet: what it needs.
        const res = app.lastResult || {};
        const split = on && res.gstMode ? gstLines(res).map((g) => `${g.label} ${rupee(g.amount)}`).join(' + ') : '';
        gst.sub.textContent = split || (!on && !hasBusinessGstin(app) ? 'Needs your GSTIN' : '');
        gst.sub.hidden = !gst.sub.textContent;
        pos.row.hidden = !(on && res.gstMode);
        if (!pos.row.hidden) fill(pos, { value: posText(res), sub: app.state?.posCode ? 'Changed by you' : 'Bore site state' });
        if (!pos.row.hidden) pos.right.append(icon('chevron-right', 'icon-xs nb-bs-chev'));
        const ro = Boolean(app.isSavedBillReadOnly);
        card.classList.toggle('is-readonly', ro);
        for (const r of Object.values(rows)) r.open.disabled = ro;
        if (ro) { disc.x.hidden = true; adv.x.hidden = true; }
        paintIcons();
    }
    app.paintBeforeSave = paint;
    const wrap = (name) => {
        const orig = app[name]?.bind(app);
        if (orig) app[name] = (...a) => { const r = orig(...a); try { paint(); } catch { /* never break the bill */ } return r; };
    };
    wrap('syncProgressiveBillSections');
    wrap('calculateAndRender');
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { try { paint(); } catch { /* ignore */ } }); };
    const form = $('tab-bill');
    form?.addEventListener('input', later);
    form?.addEventListener('change', later);
    document.addEventListener('click', later);
    later(); // not at once: looking at the page here made the phone lay out everything in the middle of the opening (31 Dec 2026)
}
