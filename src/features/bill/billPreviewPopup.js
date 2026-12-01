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
        else $('backToEditFromPreviewTopBtn')?.click();
    };
    $('bppCloseBtn').addEventListener('click', close);
    // Tap on the dark area around the sheet (wide screens) closes it too.
    popup.addEventListener('click', (e) => { if (e.target === popup) close(); });

    let wasOpen = false;
    const sync = () => {
        const open = wrap.style.display !== 'none';
        popup.hidden = !open;
        document.documentElement.classList.toggle('bpp-open', open);
        const saved = (app.loadedHistoryBillId && app.isSavedBillReadOnly) || app.isBillSavedAndReadyToShare;
        $('bppTitle').textContent = saved ? 'Saved bill' : 'Bill preview';
        $('bppSub').textContent = saved ? 'Share on WhatsApp, Image or PDF' : 'Check the bill, then Save';
        if (open && !wasOpen) {
            body.scrollTop = 0;
            requestAnimationFrame(() => $('bppCloseBtn')?.focus({ preventScroll: true }));
        }
        wasOpen = open;
    };
    new MutationObserver(sync).observe(wrap, { attributes: true, attributeFilter: ['style'] });
    // Saved / not saved changes the title without the wrapper changing.
    new MutationObserver(sync).observe(stage, { attributes: true, subtree: true, attributeFilter: ['style'] });
    sync();
}
