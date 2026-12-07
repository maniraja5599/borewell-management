// "Make Final Bill" from a saved quotation (owner's pick, 7 Dec 2026).
// The quotation opens in New Bill as a NEW Final Bill: same customer, charges and advance,
// today's date and the next bill number. Nothing is saved until the user taps Save.
// On save the quotation is marked "Billed as #…" and its advance MOVES to the bill
// (the same money must not count twice in cash in hand).

const isQuote = (b) => (b?.snapshot?.docType || 'QUOTATION') !== 'INVOICE';

/** Open a saved quotation as a new, unsaved Final Bill. Returns false when it is not a quotation. */
export function makeFinalBillFromQuote(app, quoteId) {
    const q = (app.history || []).find((h) => h.id === quoteId);
    if (!q || !isQuote(q)) return false;
    if (q.billedAs?.billNo) {
        app.showToast?.(`⚠️ #${q.billNo} is already billed as #${q.billedAs.billNo}`);
        return false;
    }
    app.closeBillDetailModal?.();
    app.closeBillSheet?.();
    app.loadBillFromHistory(q.id, false, true);

    // Detach from the saved quotation: this becomes a brand-new bill.
    app.loadedHistoryBillId = null;
    app.isSavedBillReadOnly = false;
    app.isBillPreviewOpen = false;
    app.isBillSavedAndReadyToShare = false;
    app.state.loadedHistoryBillId = null;
    app.state.isSavedBillReadOnly = false;
    app.state.fromQuoteId = q.id;

    const date = document.getElementById('billDateInput');
    if (date && app.toLocalYMD) date.value = app.toLocalYMD(new Date());
    const pill = document.querySelector('#docTypePills .doc-pill[data-doc="INVOICE"]');
    if (pill) pill.click(); // Final Bill + next bill number (and clears the quotation-only rock note)
    else { app.state.docType = 'INVOICE'; app.syncAutoBillNumber?.(true); }

    app.updateAdvanceFieldLock?.(null);
    app.updateSavedBillViewModeUI?.();
    app.calculateAndRender?.();
    app.showToast?.(`Final Bill from quotation #${q.billNo} — check depth, then Save`);
    return true;
}

/**
 * Called when a new bill is saved: links the quotation it came from and moves its advance.
 * Returns the quotation that was updated, or null.
 */
export function linkQuoteToNewBill(app, record) {
    const qid = app.state?.fromQuoteId;
    if (app.state) app.state.fromQuoteId = null;
    if (!qid || !record || isQuote(record)) return null;
    const q = (app.history || []).find((h) => h.id === qid);
    if (!q || q.id === record.id || !isQuote(q)) return null;

    q.billedAs = { id: record.id, billNo: record.billNo, at: new Date().toISOString() };
    const qAdv = (q.payments || []).filter((p) => p.isAdvance);
    const bAdv = (record.payments || []).find((p) => p.isAdvance);
    if (qAdv.length && bAdv) {
        // The bill's advance is the same money: it keeps the day it was received and who took it.
        bAdv.date = qAdv[0].date || bAdv.date;
        if (qAdv[0].by) bAdv.by = qAdv[0].by;
        q.payments = q.payments.filter((p) => !p.isAdvance);
        q.removedPaymentIds = [...new Set([...(q.removedPaymentIds || []), ...qAdv.map((p) => p.id)])];
        app.syncBillPaymentSnapshot?.(q);
        app.syncBillPaymentSnapshot?.(record);
    }
    return q;
}
