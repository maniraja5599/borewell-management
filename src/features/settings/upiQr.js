// "UPI QR on your bill" (owner, 22 Dec 2026: just enter the UPI ID and it becomes a QR on the bill).
// The ONE editor for brand.upiId / brand.upiName: Menu → UPI QR, and the row in Company profile opens it too.
// A mobile number is not a UPI ID: a QR made from it does not pay, so no QR is drawn for it (the number
// still shows on the bill as text) and the popup says how to find the real ID.
import QRCode from 'qrcode';
import { STORAGE_KEYS } from '../../data/storage.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';

/** 'ok' = name@bank, 'phone' = only a mobile number, 'empty', 'bad'. */
export function upiKind(raw) {
    const v = String(raw || '').trim();
    if (!v) return 'empty';
    if (/^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9]{1,63}$/i.test(v)) return 'ok';
    if (/^[+\d\s-]{10,16}$/.test(v) && v.replace(/\D/g, '').length >= 10) return 'phone';
    return 'bad';
}

/** The link inside the QR; empty when the ID cannot be paid to. No amount: the customer types it. */
export function upiQrText(brand) {
    if (upiKind(brand?.upiId) !== 'ok') return '';
    const name = String(brand.upiName || '').trim() || String(brand.companyName || '').trim() || 'DrillRig';
    // "@" stays as it is: some UPI apps do not read %40.
    return `upi://pay?pa=${String(brand.upiId).trim()}&pn=${encodeURIComponent(name)}&cu=INR`;
}

/** Draw it: 6 dots per square, so it stays sharp in the PDF, the picture and on paper. */
export function drawUpiQr(canvas, brand) {
    const text = upiQrText(brand);
    if (!canvas || !text) return false;
    try {
        QRCode.toCanvas(canvas, text, { scale: 6, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }, (err) => { if (err) console.warn('UPI QR not drawn:', err); });
        return true;
    } catch { return false; }
}

/** The Menu tile's line. */
export function upiTileSub(brand) {
    const k = upiKind(brand?.upiId);
    return k === 'ok' ? `On your bill · ${String(brand.upiId).trim()}` : k === 'empty' ? 'Customers scan the bill and pay' : 'QR not working · fix the UPI ID';
}

export function openUpiQr(app) {
    if (!isOwnerOrLocal()) { app?.showToast?.('Only the owner can change the UPI ID.'); return null; }
    const id = input('upiqId', { type: 'text', value: app.brand?.upiId || '', placeholder: 'e.g. 9876543210@ybl', maxlength: '80', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', inputmode: 'email' });
    const name = input('upiqName', { type: 'text', value: app.brand?.upiName || '', placeholder: app.brand?.companyName || 'e.g. S. Kumar', maxlength: '60', autocomplete: 'off' });
    const canvas = el('canvas', { class: 'uq-canvas', 'aria-label': 'Your UPI QR code' });
    const under = el('span', { class: 'uq-under' });
    const box = el('div', { class: 'uq-box' }, [canvas, under]);
    const note = el('p', { class: 'uq-note', 'aria-live': 'polite' });
    const typed = () => ({ ...app.brand, upiId: id.value.trim().replace(/\s+/g, ''), upiName: name.value.trim() });
    const say = {
        ok: 'Ready. Scan it with another phone: your name must show there. Then Save.',
        phone: 'This is a mobile number, not a UPI ID. A QR needs the full ID, with @ in it. See below where to find it.',
        bad: 'A UPI ID looks like 9876543210@ybl or name@okaxis.',
        empty: 'Type your UPI ID. The QR comes here at once.'
    };
    const paint = () => {
        const b = typed();
        const k = upiKind(b.upiId);
        box.classList.toggle('is-empty', k !== 'ok');
        canvas.hidden = !drawUpiQr(canvas, b);
        under.textContent = k === 'ok' ? b.upiId : 'QR';
        note.textContent = say[k];
        note.className = `uq-note is-${k}`;
    };
    id.addEventListener('input', paint);
    name.addEventListener('input', paint);

    const store = (upiId, upiName) => {
        app.brand.upiId = upiId;
        app.brand.upiName = upiName;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
        app.applyBrandToUI?.();
        app.renderMenuTiles?.();
    };
    const sheet = openSheet({
        title: 'UPI QR on your bill', sub: 'Customers scan and pay you', ic: 'qr-code',
        save: {
            text: 'Save',
            onSave: () => {
                const b = typed();
                const k = upiKind(b.upiId);
                if (k !== 'ok') { sheet.say(say[k]); id.focus(); return; }
                store(b.upiId, b.upiName);
                sheet.close();
                app.showToast?.('✅ Your bills now have the QR');
            }
        }
    });
    sheet.body.replaceChildren(...[
        el('div', { class: 'tt-card tt-form' }, [field('upiqId', 'Your UPI ID', id), field('upiqName', 'Name on the bank account (optional)', name)]),
        el('div', { class: 'tt-card uq-card' }, [box, note]),
        el('div', { class: 'tt-card uq-find' }, [
            el('strong', { text: 'Where is my UPI ID?' }),
            el('p', {}, [el('b', { text: 'GPay: ' }), 'tap your photo at the top. The UPI ID is under your name.']),
            el('p', {}, [el('b', { text: 'PhonePe: ' }), 'tap your photo at the top, then your UPI IDs.']),
            el('p', {}, [el('b', { text: 'Paytm: ' }), 'tap your photo at the top. The UPI ID is under your name.'])
        ]),
        app.brand?.upiId ? btn('Take the QR off my bills', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => { store('', ''); sheet.close(); app.showToast?.('The QR is off your bills'); } }) : null,
        el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'The money goes straight to your bank account. DrillRig does not touch it. After the customer pays, enter the payment on the bill.' })])
    ].filter(Boolean));
    paint();
    paintIcons();
    return sheet;
}
