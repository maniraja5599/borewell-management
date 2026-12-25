// "The UPI QR on your bill is missing" (owner, 25 Dec 2026, board 20): a business whose UPI ID is only a mobile
// number has no QR on its bills and does not know why. Owner only, a row under To do (it opens no popup by itself).
// It goes away when the QR is there, or for good with Later.
import { el } from '../../ui/sheet.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { openUpiQr, upiKind } from './upiQr.js';

const KEY = 'drillrig_upi_fix_later';
export const upiFixRow = () => ({ title: 'The UPI QR on your bill is missing', sub: 'Your UPI ID is only a mobile number. Fix it in 1 minute.', art: 'qr-code', arrow: true });

/** Show it? Only a mobile number is saved, the owner is looking, and Later was not tapped for this number. */
export const upiFixDue = (brand, { owner = true, later = '' } = {}) => Boolean(owner && upiKind(brand?.upiId) === 'phone' && later !== String(brand.upiId).trim());

export function initUpiFixCard(app) {
    if (typeof document === 'undefined' || !app) return;
    const anchor = document.getElementById('unitSetupCard') || document.getElementById('paperDueCard') || document.getElementById('stockLowCard');
    if (!anchor) return;
    const later = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
    const row = upiFixRow();
    const card = el('div', { class: 'sh-billcard', id: 'upiFixCard', hidden: true }, [
        el('span', { class: 'sh-bc-tx' }, [el('strong', { text: row.title }), el('small', { text: row.sub })]),
        el('button', { type: 'button', text: 'Later', onclick: () => { try { localStorage.setItem(KEY, String(app.brand?.upiId || '').trim()); } catch { /* ignore */ } paint(); } }),
        el('button', { type: 'button', text: 'Fix it', onclick: () => openUpiQr(app) })
    ]);
    card.ntRow = row;
    anchor.insertAdjacentElement('beforebegin', card);
    const paint = () => { const on = upiFixDue(app.brand, { owner: isOwnerOrLocal(), later: later() }); if (card.hidden === on) card.hidden = !on; };
    window.addEventListener('drillrig:upi-changed', paint);
    window.addEventListener('drillrig:sync-status', paint);
    paint();
}
