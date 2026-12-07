// "Save your changes?" (owner, 7 Dec 2026): closing a form after typing in it asks
// Save / Don't save / Keep editing, and the head shows "● Not saved" while it differs.
//
// askSaveChanges(): the box itself.
// guardPopup(): for the old HTML popups (customer, payment). It never edits their own
//   listeners: ✕ / Cancel / tap outside / Escape are caught first (capture phase), and only
//   when something changed since the popup opened. Closing after a Save is not touched.

const FIELDS = 'input:not([type="hidden"]):not([type="file"]), select, textarea';

/** Values of every field inside root, as one string (to compare). */
export function formSnapshot(root) {
    if (!root) return '';
    return JSON.stringify([...root.querySelectorAll(FIELDS)].map((f) => (f.type === 'checkbox' || f.type === 'radio') ? f.checked : f.value));
}

let openBox = null;

/** The box. onSave / onDiscard are called after it closes; "Keep editing" just closes it. */
export function askSaveChanges({ title = 'Save your changes?', text = 'If you close now, what you changed is lost.', onSave, onDiscard } = {}) {
    openBox?.remove();
    const box = document.createElement('div');
    box.className = 'unsaved-overlay';
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'unsavedTitle');
    box.innerHTML = `
        <div class="unsaved-card">
            <h3 id="unsavedTitle"></h3>
            <p class="unsaved-text"></p>
            <button type="button" class="unsaved-save">Save</button>
            <button type="button" class="unsaved-discard">Don't save</button>
            <button type="button" class="unsaved-keep">Keep editing</button>
        </div>`;
    box.querySelector('h3').textContent = title;
    box.querySelector('.unsaved-text').textContent = text;
    const done = (fn) => () => { box.remove(); openBox = null; document.removeEventListener('keydown', onKey, true); fn?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done()(); } };
    box.querySelector('.unsaved-save').addEventListener('click', done(onSave));
    box.querySelector('.unsaved-discard').addEventListener('click', done(onDiscard));
    box.querySelector('.unsaved-keep').addEventListener('click', done());
    box.addEventListener('click', (e) => { if (e.target === box) done()(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(box);
    openBox = box;
    setTimeout(() => box.querySelector('.unsaved-save')?.focus(), 30);
    return box;
}

/**
 * Watch one HTML popup. overlay: the backdrop element; closeIds: buttons that close without
 * saving; saveId: the Save button; close(): closes without saving.
 */
export function guardPopup({ overlay, closeIds = [], saveId, close, dialogSel = '.cust-popup-dialog' }) {
    if (!overlay || overlay.dataset.guarded) return;
    overlay.dataset.guarded = '1';
    const dialog = overlay.querySelector(dialogSel) || overlay;
    let snap = null;
    const visible = () => overlay.style.display !== 'none' && overlay.isConnected;
    const dirty = () => snap !== null && visible() && formSnapshot(dialog) !== snap;
    const paint = () => { if (dirty()) dialog.dataset.dirty = '1'; else delete dialog.dataset.dirty; };
    const take = () => { snap = formSnapshot(dialog); delete dialog.dataset.dirty; };

    // A fresh snapshot each time it opens (after the form is filled in).
    new MutationObserver(() => {
        if (visible()) setTimeout(take, 120);
        else { snap = null; delete dialog.dataset.dirty; }
    }).observe(overlay, { attributes: true, attributeFilter: ['style'] });
    dialog.addEventListener('input', paint);
    dialog.addEventListener('change', paint);

    const ask = (e) => {
        if (!dirty()) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        askSaveChanges({
            onSave: () => document.getElementById(saveId)?.click(),
            onDiscard: () => { snap = null; close(); }
        });
    };
    closeIds.forEach((id) => document.getElementById(id)?.addEventListener('click', ask, true));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) ask(e); }, true);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !openBox && visible()) ask(e); }, true);
    // A Save that worked closes the popup itself; a Save that stopped on a check keeps it dirty.
    document.getElementById(saveId)?.addEventListener('click', () => setTimeout(() => { if (visible()) paint(); }, 200));
    return { take, dirty };
}

/** The app's popups that are forms. */
export function initUnsavedGuards(app) {
    guardPopup({
        overlay: document.getElementById('crmCustomerFormDrawer'),
        closeIds: ['closeCrmFormDrawerBtn', 'cancelCrmPopupBtn'],
        saveId: 'saveCrmCustomerBtn',
        close: () => app.closeCustomerPopupModal()
    });
    guardPopup({
        overlay: document.getElementById('recordPaymentModalOverlay'),
        closeIds: ['closeRecordPaymentModalBtn'],
        saveId: 'rpmSavePaymentBtn',
        close: () => app.closeRecordPaymentModal()
    });
}
