// GST on a bill (owner, 21 Dec 2026, canvas "DrillRig – GST bill").
//  - GST can be added only by a business with its own GSTIN (checked before the switch turns on).
//  - Place of supply for work on land = the bore site's state. Same state as the business's GSTIN
//    → CGST + SGST (half each); another state → IGST (whole rate).
//  - SAC 995434 (water well drilling) prints on the tax invoice.
// Pure: the codes come in from the app (gstContext in CalcMixin).

export const SAC_BOREWELL = '995434';
export const SAC_TEXT = 'Water well drilling';

/**
 * Split one GST amount into CGST + SGST (same state) or IGST (other state).
 * supplierCode / posCode are 2-digit GST state codes; an empty place of supply = same state.
 */
export function gstSplit(gstAmount, supplierCode, posCode) {
    const amount = Math.max(0, Math.round(Number(gstAmount) || 0));
    const pos = String(posCode || supplierCode || '');
    const inter = Boolean(supplierCode) && pos !== String(supplierCode);
    if (inter) return { gstMode: 'inter', cgstAmount: 0, sgstAmount: 0, igstAmount: amount };
    const cgst = Math.round(amount / 2);
    return { gstMode: 'intra', cgstAmount: cgst, sgstAmount: amount - cgst, igstAmount: 0 };
}

/** "9" for 9, "2.5" for 2.5. */
export const rateText = (r) => String(Math.round((Number(r) || 0) * 100) / 100);

/**
 * The GST lines a tax invoice prints, from a bill result / saved snapshot.
 * Old GST bills (no gstMode) give one "GST (18%)" line, exactly as before.
 */
export function gstLines(snap) {
    if (!snap?.gstEnabled) return [];
    const pct = snap.gstPercentage ?? 18;
    if (!snap.gstMode) return [{ label: `GST (${rateText(pct)}%)`, amount: Math.round(Number(snap.gstAmount) || 0) }];
    if (snap.gstMode === 'inter') return [{ label: `IGST ${rateText(pct)}%`, amount: snap.igstAmount }];
    const half = rateText(pct / 2);
    return [
        { label: `CGST ${half}%`, amount: snap.cgstAmount },
        { label: `SGST ${half}%`, amount: snap.sgstAmount }
    ];
}

/** True for a bill that prints as a TAX INVOICE (final bill, GST on, new GST paper). */
export function isTaxInvoice(snap) {
    return Boolean(snap?.gstEnabled && snap?.gstMode && (snap.docType || 'QUOTATION') === 'INVOICE');
}

/** "Tamil Nadu (33)" */
export function posText(snap) {
    if (!snap?.posCode) return '';
    return snap.posName ? `${snap.posName} (${snap.posCode})` : snap.posCode;
}
