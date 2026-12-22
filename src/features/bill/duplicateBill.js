// Duplicate bill check (owner, 1 Dec 2026: "duplicate entry ilatha mari venum").
// Before a NEW bill is saved: is there already a bill of the same kind for the same customer,
// on the same date, for the same depth (or the same total when there is no depth)?
// If so, a sheet asks: open that bill, or save this one as a new bill anyway.
import { svg3d } from '../../ui/icons3d.js';

const lower = (v) => String(v || '').trim().toLowerCase();
const digits = (v) => String(v || '').replace(/\D/g, '').slice(-10);

/** The saved bill this one most likely repeats, or null. */
export function findLikelyDuplicateBill(app, { name, phone, customerId, date, res }) {
    if (!res || !date) return null;
    const depth = Math.round(Number(res.totalDepth) || 0);
    const total = Math.round(Number(res.grandTotal) || 0);
    const docType = res.docType || 'INVOICE';
    const ph = digits(phone);
    const nm = lower(name);
    return (app.history || []).find((b) => {
        const snap = b?.snapshot || {};
        if ((snap.docType || 'QUOTATION') !== docType) return false;
        if (app.getHistoryItemDateStr(b) !== date) return false;
        const sameCustomer = (customerId && b.customerId)
            ? customerId === b.customerId
            : (ph && digits(b.custPhone)) ? ph === digits(b.custPhone) : (nm && nm === lower(b.custName));
        if (!sameCustomer) return false;
        const bDepth = Math.round(Number(snap.totalDepth) || 0);
        return depth > 0 ? bDepth === depth : Math.round(Number(snap.grandTotal) || 0) === total;
    }) || null;
}

/** Head of the two small bill questions: 3D picture, title + line, ✕ (same as every popup, 22 Dec 2026). */
const head = (pic, id, title, text) => `
            <div class="dup-bill-head">
                <span class="dup-bill-pic" aria-hidden="true">${svg3d(pic, 36)}</span>
                <div><h3 id="${id}">${title}</h3><p>${text}</p></div>
                <button type="button" class="dup-bill-x" aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
            </div>`;

/** Bottom sheet: "Open #AB-100" (no new bill) or "Save as new". */
export function showDuplicateBillSheet(app, bill, { onSaveNew, onOpen }) {
    document.querySelector('.dup-bill-overlay')?.remove();
    const snap = bill.snapshot || {};
    const time = bill.createdAt ? new Date(bill.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
    const overlay = document.createElement('div');
    overlay.className = 'dup-bill-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'dupBillTitle');
    const esc = (v) => app.escapeHtml(String(v ?? ''));
    const depth = Number(snap.totalDepth) || 0;
    overlay.innerHTML = `
        <div class="dup-bill-sheet">
            ${head('file-text', 'dupBillTitle', 'This bill looks already saved', `Same customer, same date${depth ? ', same depth' : ', same total'}.`)}
            <div class="dup-bill-facts">
                <span>Saved bill</span><strong>#${esc(bill.billNo)}${time ? ' · ' + esc(time) : ''}</strong>
                <span>Customer</span><strong>${esc(bill.custName || '—')}</strong>
                ${depth ? `<span>Depth</span><strong>${esc(depth)} ft</strong>` : ''}
                <span>Total</span><strong>${esc(app.formatINR(snap.grandTotal || 0))}</strong>
            </div>
            <button type="button" class="dup-bill-open">Open #${esc(bill.billNo)} (no new bill)</button>
            <div class="dup-bill-row">
                <button type="button" class="dup-bill-cancel">Back</button>
                <button type="button" class="dup-bill-new">Save as new bill</button>
            </div>
        </div>`;
    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.dup-bill-x').addEventListener('click', close);
    overlay.querySelector('.dup-bill-cancel').addEventListener('click', close);
    overlay.querySelector('.dup-bill-open').addEventListener('click', () => { close(); onOpen?.(); });
    overlay.querySelector('.dup-bill-new').addEventListener('click', () => { close(); onSaveNew?.(); });
    document.body.appendChild(overlay);
    overlay.querySelector('.dup-bill-open').focus();
}

/** Saving a bill dated after today: ask once (owner, 11 Dec 2026). */
export function showFutureDateSheet(app, dateLabel, { onSave, onChange }) {
    document.querySelector('.dup-bill-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.className = 'dup-bill-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'futureDateTitle');
    overlay.innerHTML = `
        <div class="dup-bill-sheet">
            ${head('calendar-check', 'futureDateTitle', 'Save with a future date?', `Bill date is ${app.escapeHtml(String(dateLabel))}. Is that right?`)}
            <div class="dup-bill-row">
                <button type="button" class="dup-bill-cancel">Change date</button>
                <button type="button" class="dup-bill-new">Yes, save</button>
            </div>
        </div>`;
    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.dup-bill-x').addEventListener('click', close);
    overlay.querySelector('.dup-bill-cancel').addEventListener('click', () => { close(); onChange?.(); });
    overlay.querySelector('.dup-bill-new').addEventListener('click', () => { close(); onSave?.(); });
    document.body.appendChild(overlay);
    overlay.querySelector('.dup-bill-new').focus();
}
