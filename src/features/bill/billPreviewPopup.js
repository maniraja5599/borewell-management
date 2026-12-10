// Bill preview as a popup (owner, 1 Dec 2026: "preview pop la vara mari").
//
// The bill paper (#billReceiptPreviewWrapper) and its Save / Share buttons
// (#billPreviewActionStage) used to sit at the bottom of the New Bill page. They now open in a
// full-height sheet over the page. Nothing about them changes: same ids, same handlers; this file
// only moves the two blocks into the sheet (still inside #tab-bill, so their styles keep working)
// and shows the sheet whenever the app shows the preview (syncProgressiveBillSections sets
// the wrapper's display). The ✕ does what "Edit bill" did, or goes back to Bills when a saved
// bill is open read-only.

const $ = (id) => document.getElementById(id);

export function initBillPreviewPopup(app) {
    const wrap = $('billReceiptPreviewWrapper');
    const stage = $('billPreviewActionStage');
    if (!app || !wrap || !stage || $('billPreviewPopup')) return;

    const popup = document.createElement('div');
    popup.id = 'billPreviewPopup';
    popup.className = 'bpp-overlay';
    popup.hidden = true;
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-modal', 'true');
    popup.setAttribute('aria-labelledby', 'bppTitle');
    popup.innerHTML = `
        <div class="bpp-sheet">
            <div class="bpp-head">
                <span class="bpp-check" id="bppCheck" hidden aria-hidden="true">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>
                </span>
                <div class="bpp-titles">
                    <strong id="bppTitle">Bill preview</strong>
                    <small id="bppSub">Check the bill, then Save</small>
                </div>
                <button type="button" class="bpp-close" id="bppCloseBtn" aria-label="Close preview">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
                </button>
            </div>
            <div class="bpp-body"></div>
            <div class="bpp-foot"></div>
        </div>`;
    wrap.before(popup);
    popup.querySelector('.bpp-body').appendChild(wrap);
    popup.querySelector('.bpp-foot').appendChild(stage);
    const body = popup.querySelector('.bpp-body');

    const close = () => {
        if (app.loadedHistoryBillId && app.isSavedBillReadOnly) $('backToSavedBillsBtn')?.click();
        // Just saved: ✕ = "New bill". Going back to the form left the saved bill's customer, advance
        // and discount there, and they went into the next customer's bill (owner, 10 Dec 2026).
        // "Edit bill" is the way back into the saved one.
        else if (app.isBillSavedAndReadyToShare && typeof app.startNewBill === 'function') app.startNewBill({ fresh: true, quiet: true });
        else $('backToEditFromPreviewTopBtn')?.click();
    };
    $('bppCloseBtn').addEventListener('click', close);
    // Tap on the dark area around the sheet (wide screens) closes it too.
    popup.addEventListener('click', (e) => { if (e.target === popup) close(); });

    let wasOpen = false;
    const sync = () => {
        // Open only while New Bill is on screen: ✕ on a saved bill goes to Bills and leaves the paper "shown"
        // inside the hidden New Bill tab. The page lock (bpp-open) stayed on and no page would scroll (8 Dec 2026).
        const open = wrap.style.display !== 'none' && !!$('tab-bill')?.classList.contains('active');
        popup.hidden = !open;
        document.documentElement.classList.toggle('bpp-open', open);
        const saved = !!((app.loadedHistoryBillId && app.isSavedBillReadOnly) || app.isBillSavedAndReadyToShare);
        // Saved (owner's pick 1-B, 2 Dec 2026): the title bar itself turns green "Saved · #AB-101",
        // so no floating message has to cover the title or the ✕.
        popup.classList.toggle('is-saved', saved);
        $('bppCheck').hidden = !saved;
        if (saved) {
            const no = String($('billNoInput')?.value || '').trim();
            const cust = String(app.state?.custName || '').trim();
            const total = app.lastResult?.grandTotal;
            $('bppTitle').textContent = no ? `Saved · #${no}` : 'Saved bill';
            $('bppSub').textContent = [cust, Number.isFinite(total) ? app.formatINR?.(total) : '', 'in bill book'].filter(Boolean).join(' · ');
        } else {
            $('bppTitle').textContent = 'Bill preview';
            $('bppSub').textContent = 'Check the bill, then Save';
        }
        if (open && !wasOpen) {
            body.scrollTop = 0;
            requestAnimationFrame(() => $('bppCloseBtn')?.focus({ preventScroll: true }));
        }
        if (open !== wasOpen) app.refreshFirstBillCoach?.();
        wasOpen = open;
    };
    new MutationObserver(sync).observe(wrap, { attributes: true, attributeFilter: ['style'] });
    if ($('tab-bill')) new MutationObserver(sync).observe($('tab-bill'), { attributes: true, attributeFilter: ['class'] });
    // Saved / not saved changes the title without the wrapper changing.
    new MutationObserver(sync).observe(stage, { attributes: true, subtree: true, attributeFilter: ['style'] });
    sync();
}
