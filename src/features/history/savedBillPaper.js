// The bill paper for a SAVED bill (Bills list → tap a bill; owner picked "A · status card", 1 Dec 2026).
//
// Same look as the New Bill preview / WhatsApp image / PDF (bill-paper-c.css):
//  - the letterhead (logo, company, phones, GSTIN) and the footer (thank-you note, UPI QR,
//    signature, "Made with DrillRig") are copied from the live #printableBillCard, which
//    applyBrandToUI keeps up to date, so they always match the company profile;
//  - everything else (number, date, customer, table, totals) comes from the saved bill's own
//    snapshot. Nothing is recalculated and nothing on the New Bill screen is touched.

import { siteText, checkGstin } from '../customers/place.js';
import { rupeesInWords } from '../../core/amountWords.js';
import { paidLabel } from '../payments/paidLabel.js';
import { gstLines, isTaxInvoice, posText, SAC_BOREWELL, SAC_TEXT } from '../../core/gstTax.js';

const stripIds = (root) => {
    root.removeAttribute?.('id');
    root.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    root.querySelectorAll('[data-i18n]').forEach((el) => el.removeAttribute('data-i18n'));
};

/** A .bill-receipt-card element for one saved bill. */
export function buildSavedBillPaper(app, item) {
    const snap = item?.snapshot || {};
    const esc = (v) => app.escapeHtml(String(v ?? ''));
    const inr = (n) => app.formatINR(Math.round(Number(n) || 0));
    const n = (v) => Math.round(Number(v) || 0);
    const live = app.paperCard || document.getElementById('printableBillCard'); // paperCard: the admin console's own letterhead

    const card = document.createElement('div');
    card.className = 'bill-receipt-card bill-style-c saved-bill-paper';
    if (live?.classList.contains('has-logo')) card.classList.add('has-logo');
    // Tax invoice papers only for bills saved with the new GST lines; older GST bills stay as they were.
    const taxInv = isTaxInvoice(snap);
    if (taxInv) card.classList.add('is-tax-invoice');

    // ---- Letterhead (copied), with this bill's type, number and date ----
    const header = live?.querySelector('.receipt-header')?.cloneNode(true);
    if (header) {
        stripIds(header);
        const docType = snap.docType || 'QUOTATION';
        const badge = header.querySelector('.receipt-doc-badge');
        if (badge) {
            badge.textContent = taxInv ? 'TAX INVOICE' : app.getDocTypeTitle(docType);
            badge.classList.toggle('doc-is-quote', docType !== 'INVOICE');
            badge.classList.toggle('doc-is-invoice', docType === 'INVOICE');
        }
        const right = header.querySelector('.receipt-meta-right');
        if (right) {
            const ymd = app.getHistoryItemDateStr(item);
            const date = ymd ? new Date(ymd).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
            right.innerHTML = `<span>No: #${esc(item.billNo)}</span>${date ? `<span class="meta-pipe">|</span><span>${esc(date)}</span>` : ''}`;
        }
        card.appendChild(header);
    }

    // ---- Customer + work ----
    const typeStr = `${snap.drillingType === 'repair' ? 'Re-Bore' : 'New Bore'} (${snap.boreDia || '6.5"'})`;
    const depth = n(snap.totalDepth);
    const custRows = [
        ['Customer:', item.custName],
        ['Mobile:', item.custPhone ? app.formatPhoneWithCountryCode(item.custPhone) : ''],
        ['Address:', item.custAddress || ''],
        ['Site:', item.custLocation ? siteText(item.custLocation, item.custDistrict, item.custState, { keepWhole: true }) : ''],
        ['Client GSTIN:', snap.gstEnabled && (!snap.gstMode || checkGstin(item.custGst || snap.custGst).ok) ? (item.custGst || snap.custGst || '') : ''],
        ['Supply:', snap.gstMode ? `${posText(snap)} · bore site` : ''],
        ['Work:', depth > 0 ? `${typeStr} · ${depth} ft` : typeStr]
    ].filter(([, v]) => String(v || '').trim());
    const custHtml = `<div class="receipt-customer-box"><div class="cust-grid">${custRows.map(([l, v]) =>
        `<div><span class="c-lbl">${esc(l)}</span> <strong>${esc(v)}</strong></div>`).join('')}</div></div>`;

    // ---- Table ----
    const slabs = Array.isArray(snap.slabDetails) ? snap.slabDetails : [];
    const slabRows = slabs.length
        ? slabs.map((s) => `<div class="slab-row">
                <span class="s-range">${s.slabIndex === -1 ? 'Flushing' : 'Drilling'} ${esc(String(s.range || '').replace(/\s*\(Flush\)/i, '').replace(/^0+(?=\d)/, '').replace(/\s*ft$/i, ''))}</span>
                <span class="s-feet">${esc(s.depth)}</span>
                <span class="s-rate">₹${esc(s.rate)}</span>
                <span class="s-cost">${inr(s.cost)}</span>
            </div>`).join('')
        : `<div class="slab-row"><span class="s-range">—</span><span class="s-feet">—</span><span class="s-rate">₹${esc(snap.baseDrillingRate || 0)}</span><span class="s-cost">₹0</span></div>`;

    const line = (label, amount, cls = '') => `<div class="charge-line ${cls}"><span>${esc(label)}</span><strong>${amount}</strong></div>`;
    const c1 = app.getCasing1Name?.() || '7" Casing Pipe';
    const c2 = app.getCasing2Name?.() || '10" Casing Pipe';
    const pipeRow = (label, ft, rate, cost) => `<div class="slab-row casing-row"><span class="s-range">${esc(label)}</span><span class="s-feet">${esc(ft)}</span><span class="s-rate">₹${esc(rate)}</span><strong class="s-cost">${inr(cost)}</strong></div>`;
    const lines = [line('Total Drilling Cost', inr(snap.drillingCost), 'highlight-drilling')];
    if (Number(snap.pvc7Length) > 0) {
        const name = app.casing7LineName ? app.casing7LineName(snap, c1) : c1;
        lines.push(pipeRow(name, snap.pvc7Length, snap.pvc7Rate, snap.pvc7Cost));
    }
    if (Number(snap.pvc10Length) > 0) lines.push(pipeRow(c2, snap.pvc10Length, snap.pvc10Rate, snap.pvc10Cost));
    (snap.extraItems || []).forEach((it) => lines.push(line(app.extraItemBillLabel ? app.extraItemBillLabel(it) : (it.name || 'Other item'), inr(it.amount))));
    lines.push(line('Bore Bata (Per Bore)', inr(snap.boreBataCost)));
    if (n(snap.collarCapCost) > 0) lines.push(line('Collar / Cap / Welding', inr(snap.collarCapCost)));
    if (n(snap.transportSurveyCost) > 0) lines.push(line('Transport / Survey', inr(snap.transportSurveyCost)));
    if (n(snap.customExtraAmount) > 0) lines.push(line(snap.customExtraLabel || 'Extra Charges', inr(snap.customExtraAmount)));
    const hasDisc = n(snap.discountAmount) > 0;
    if (snap.gstMode) lines.push(`<div class="charge-line sac-line"><span>${esc(`SAC ${snap.sac || SAC_BOREWELL} · ${SAC_TEXT}`)}</span></div>`);
    lines.push(line(snap.gstMode && !hasDisc ? 'Taxable value' : 'Subtotal', inr(snap.grossSubtotal), 'subtotal-line'));
    if (hasDisc) lines.push(line('Discount', `− ${inr(snap.discountAmount)}`, 'discount-line'));
    if (snap.gstMode && hasDisc) lines.push(line('Taxable value', inr(snap.taxableAmount), 'subtotal-line'));
    gstLines(snap).forEach((g) => lines.push(line(g.label, inr(g.amount), 'gst-line')));
    if (n(snap.paymentDiscount) > 0) lines.push(line('Discount on payment', `− ${inr(snap.paymentDiscount)}`, 'discount-line'));
    lines.push(`<div class="charge-line grand-total-line"><div><span class="gt-title">TOTAL AMOUNT</span></div><span class="gt-value">${inr(snap.grandTotal)}</span></div>`);
    const showsBalance = n(snap.advancePaidAmount) > 0 || n(snap.paymentDiscount) > 0;
    if (showsBalance) {
        if (n(snap.advancePaidAmount) > 0) lines.push(line(paidLabel(snap), `− ${inr(snap.advancePaidAmount)}`, 'advance-line'));
        lines.push(line('BALANCE PAYABLE', inr(snap.balancePayable), 'balance-due-line'));
    }
    const wordsOf = showsBalance ? n(snap.balancePayable) : n(snap.grandTotal);
    if (wordsOf > 0) lines.push(`<div class="rcpt-amount-words">${esc(rupeesInWords(wordsOf))}</div>`);

    card.insertAdjacentHTML('beforeend', `${custHtml}
        <div class="receipt-slab-section">
            <div class="slab-table-header"><span>Particulars</span><span>Feet</span><span>Rate/ft</span><span>Amount</span></div>
            <div class="slab-table-body">${slabRows}</div>
        </div>
        <div class="receipt-charges-list">${lines.join('')}</div>`);

    // ---- Footer (copied), with this bill's note and its own thank-you text ----
    const footer = live?.querySelector('.receipt-footer');
    if (footer) {
        const f = footer.cloneNode(true);
        // The UPI QR is drawn on a canvas: a copy starts empty.
        footer.querySelectorAll('canvas').forEach((src, i) => {
            const dst = f.querySelectorAll('canvas')[i];
            try { dst?.getContext('2d')?.drawImage(src, 0, 0); } catch { /* leave it blank */ }
        });
        stripIds(f);
        const docType = snap.docType || 'QUOTATION';
        const terms = f.querySelector('.receipt-note');
        if (terms) {
            const note = app.getDocFooterTermsNote(docType === 'QUOTATION' ? 'QUOTATION' : 'INVOICE');
            terms.textContent = note;
            terms.style.display = note ? 'block' : 'none';
        }
        const remark = f.querySelector('.receipt-custom-remark');
        if (remark) {
            let txt = String(snap.customNote || '').trim();
            if (docType === 'INVOICE' && /பாறை கடினம்|rock strata/i.test(txt)) txt = '';
            remark.style.display = txt ? 'block' : 'none';
            const t = remark.querySelector('.rcr-txt');
            if (t) t.textContent = txt;
        }
        card.appendChild(f);
    }
    return card;
}
