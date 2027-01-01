// "UPI QR on your bill" (owner, 22 Dec 2026: just enter the UPI ID and it becomes a QR on the bill).
// The ONE editor for brand.upiId / brand.upiName: the UPI QR row in Company profile.
// A mobile number is not a UPI ID: a QR made from it does not pay, so no QR is drawn for it (the number
// still shows on the bill as text) and the popup says how to find the real ID.
import QRCode from 'qrcode';
import { STORAGE_KEYS } from '../../data/storage.js';
import { isOwnerOrLocal } from '../../cloud/access.js';
import { cleanMobile } from '../../core/phone.js';
import { el, btn, field, input, openSheet, seg } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { readQrPicture } from './qrPicture.js';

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
    if (canvas.dataset?.qr === text && canvas.width > 40) return true; // the same QR is there already
    try {
        QRCode.toCanvas(canvas, text, { scale: 6, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }, (err) => { if (err) console.warn('UPI QR not drawn:', err); else if (canvas.dataset) canvas.dataset.qr = text; });
        return true;
    } catch { return false; }
}

/** A PhonePe ID made from a mobile number, '' when it is not an Indian mobile. Paytm and GPay IDs cannot be known from the number. */
export function phonePeId(raw) {
    const n = cleanMobile(raw);
    return /^[6-9]\d{9}$/.test(n || '') ? `${n}@ybl` : '';
}

const NO_QR = {
    picture: 'This picture does not open. Choose another one.',
    none: 'No QR found in this picture. Take it again: the whole QR, straight and sharp.',
    other: 'This QR is not a UPI QR. Choose the one your customers scan to pay you.',
    net: 'No signal. Turn the internet on and choose the picture again.'
};

/**
 * Three ways, the easiest first (owner, 25 Dec 2026, boards 17 to 20): a picture of the QR the owner already has,
 * the UPI ID typed, or only a mobile number typed: which app is it?
 */
export function openUpiQr(app) {
    if (!isOwnerOrLocal()) { app?.showToast?.('Only the owner can change the UPI ID.'); return null; }
    const id = input('upiqId', { type: 'text', value: app.brand?.upiId || '', placeholder: 'e.g. 9876543210@ybl', maxlength: '80', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', inputmode: 'email' });
    const name = input('upiqName', { type: 'text', value: app.brand?.upiName || '', placeholder: app.brand?.companyName || 'e.g. S. Kumar', maxlength: '60', autocomplete: 'off' });
    const typed = () => ({ ...app.brand, upiId: id.value.trim().replace(/\s+/g, ''), upiName: name.value.trim() });
    const pic3 = (n, px) => { const s = el('span', { class: 'uq-pic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(n, px); return s; };
    const headOf = (n, title, sub) => el('div', { class: 'uq-head' }, [pic3(n, 44), el('span', {}, [title, sub])]);
    const qrBox = (label) => {
        const canvas = el('canvas', { class: 'uq-canvas', 'aria-label': label });
        return { canvas, draw: (b) => { canvas.hidden = !drawUpiQr(canvas, b); } };
    };

    const store = (upiId, upiName, said) => {
        app.brand.upiId = upiId;
        app.brand.upiName = upiName;
        app.saveToStorage(STORAGE_KEYS.brand, app.brand);
        app.applyBrandToUI?.();
        app.renderMenuTiles?.();
        window.dispatchEvent(new CustomEvent('drillrig:upi-changed'));
        sheet.close();
        app.showToast?.(said);
    };
    const save = () => {
        const b = typed();
        const k = upiKind(b.upiId);
        if (k !== 'ok') { sheet.say(k === 'phone' ? 'This is only a mobile number. Which app is it? See below.' : k === 'bad' ? 'A UPI ID looks like 9876543210@ybl or name@okaxis.' : 'Choose your QR picture, or type your UPI ID.'); return; }
        store(b.upiId, b.upiName, '✅ Your bills now have the QR');
    };
    const sheet = openSheet({ title: 'UPI QR on your bill', sub: 'Customers scan and pay you', ic: 'qr-code', save: { text: 'Save', onSave: save } });

    // ---- 1. the QR the owner already has
    const file = (cam) => el('input', { type: 'file', accept: 'image/*', ...(cam ? { capture: 'environment' } : {}), hidden: true, class: cam ? 'uq-cam' : 'uq-file', onchange: (e) => read(e.target) });
    const [album, camera] = [file(false), file(true)];
    let busy = false;
    async function read(box) {
        const f = box.files?.[0];
        if (!f || busy) return;
        busy = true;
        pick.setAttribute('aria-busy', 'true');
        sheet.say('Reading the picture …', true);
        const got = await readQrPicture(f);
        box.value = ''; // the same picture can be chosen again
        busy = false;
        pick.removeAttribute('aria-busy');
        if (!sheet.body.isConnected) return;
        if (got.why) { sheet.say(NO_QR[got.why]); return; }
        sheet.say('');
        id.value = got.upiId; name.value = got.upiName;
        found = true;
        paint();
        id.dispatchEvent(new Event('change', { bubbles: true })); // "Changes not saved"
    }
    const choose = () => album.click();
    const pick = el('div', { class: 'tt-card uq-pick' }, [
        headOf('image', el('strong', { text: 'Use the QR you already have' }), el('small', { text: 'GPay, PhonePe or Paytm: open your QR there and take a screenshot' })),
        btn('Choose my QR picture', { kind: 'pri', cls: 'tt-wide uq-choose', onclick: choose }),
        btn('Take a photo of my QR board', { cls: 'tt-wide', onclick: () => camera.click() }),
        el('small', { class: 'uq-safe', text: 'The picture stays on your phone. DrillRig only reads the UPI ID in it, the picture is not kept.' }), album, camera
    ]);

    // ---- found in the picture: is it yours?
    let found = false;
    const fQr = qrBox('The QR for your bills');
    const fName = el('strong', { class: 'uq-name' });
    const fId = el('span', { class: 'uq-under' });
    const foundCard = el('div', { class: 'uq-part uq-found', 'aria-live': 'polite' }, [
        el('div', { class: 'tt-card uq-card' }, [fQr.canvas, fName, fId]),
        el('p', { class: 'uq-ask', text: 'Is this your name and your UPI ID? The money goes there.' }),
        btn('Yes, put it on my bills', { kind: 'pri', cls: 'tt-wide uq-yes', onclick: save }),
        btn('Choose another picture', { cls: 'tt-wide', onclick: choose })
    ]);

    // ---- 2. typed
    const note = el('p', { class: 'uq-note', 'aria-live': 'polite' });
    const typeCard = el('div', { class: 'uq-part' }, [
        el('div', { class: 'tt-label', text: 'Or type it' }),
        el('div', { class: 'tt-card tt-form' }, [field('upiqId', 'Your UPI ID', id), field('upiqName', 'Name on the bank account (optional)', name), note])
    ]);
    const tQr = qrBox('Your UPI QR code');
    const under = el('span', { class: 'uq-under' });
    const qrCard = el('div', { class: 'tt-card uq-card' }, [tQr.canvas, under, el('p', { class: 'uq-note is-ok', text: 'Scan it with another phone: your name must show there.' })]);

    // ---- 3. only a mobile number: which app?
    let which = 'phonepe';
    const nQr = qrBox('A try with PhonePe');
    const nTitle = el('strong');
    const nBody = el('div', { class: 'uq-part' });
    const numCard = el('div', { class: 'uq-part' }, [
        el('div', { class: 'tt-card uq-num' }, [
            headOf('phone-user', nTitle, el('small', { text: 'A QR needs the UPI ID. Which app is it?' })),
            seg('upiqApp', [{ key: 'phonepe', label: 'PhonePe' }, { key: 'paytm', label: 'Paytm' }, { key: 'gpay', label: 'GPay' }], which, (k) => { which = k; paint(); })
        ]), nBody
    ]);
    function paintNumber(b) {
        nTitle.textContent = `${b.upiId} is only a number`;
        const pe = which === 'phonepe' ? phonePeId(b.upiId) : '';
        if (pe) nQr.draw({ ...b, upiId: pe });
        nBody.replaceChildren(...(pe ? [
            el('div', { class: 'tt-card uq-try' }, [nQr.canvas, el('span', {}, [el('strong', { text: pe }), el('small', { text: 'Scan it once with another phone. Does your name show?' })])]),
            btn('Yes, my name shows. Save', { kind: 'pri', cls: 'tt-wide uq-yes', onclick: () => store(pe, b.upiName, '✅ Your bills now have the QR') }),
            btn('No, choose my QR picture', { cls: 'tt-wide', onclick: choose })
        ] : [
            el('p', { class: 'uq-ask', text: which === 'phonepe' ? 'This number is not an Indian mobile number. Use a picture of your QR.' : `${which === 'gpay' ? 'GPay' : 'Paytm'}: open the app, tap your photo at the top, and take a screenshot of the QR there.` }),
            btn('Choose my QR picture', { kind: 'pri', cls: 'tt-wide', onclick: choose })
        ]));
    }

    const find = el('div', { class: 'tt-card uq-find' }, [
        el('strong', { text: 'Where is my UPI ID?' }),
        el('p', {}, [el('b', { text: 'GPay: ' }), 'tap your photo at the top. The UPI ID is under your name.']),
        el('p', {}, [el('b', { text: 'PhonePe: ' }), 'tap your photo at the top, then your UPI IDs.']),
        el('p', {}, [el('b', { text: 'Paytm: ' }), 'tap your photo at the top. The UPI ID is under your name.'])
    ]);
    const paint = () => {
        const b = typed();
        const k = upiKind(b.upiId);
        foundCard.hidden = !found;
        for (const x of [pick, typeCard, ...rest]) x.hidden = found;
        qrCard.hidden = found || k !== 'ok';
        numCard.hidden = found || k !== 'phone';
        note.hidden = k === 'ok' || k === 'phone' || k === 'empty';
        note.textContent = 'A UPI ID looks like 9876543210@ybl or name@okaxis.';
        note.className = `uq-note is-${k}`;
        if (found) { fQr.draw(b); fName.textContent = b.upiName || app.brand?.companyName || ''; fId.textContent = b.upiId; }
        if (!qrCard.hidden) { tQr.draw(b); under.textContent = b.upiId; }
        if (!numCard.hidden) paintNumber(b);
    };
    id.addEventListener('input', () => paint());
    name.addEventListener('input', () => paint());
    const rest = [
        find,
        app.brand?.upiId ? btn('Take the QR off my bills', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: () => store('', '', 'The QR is off your bills') }) : null,
        el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: 'The money goes straight to your bank account. DrillRig does not touch it. After the customer pays, enter the payment on the bill.' })])
    ].filter(Boolean);
    // What is saved now comes first; while typing the same cards come under the box, so nothing jumps.
    const now = upiKind(app.brand?.upiId);
    const own = [qrCard, numCard];
    sheet.body.replaceChildren(foundCard, ...(now === 'ok' || now === 'phone' ? [...own, pick, typeCard] : [pick, typeCard, ...own]), ...rest);
    paint();
    paintIcons();
    return sheet;
}
