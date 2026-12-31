// Company profile (owner pick A, 23 Dec 2026, canvas "Company profile" A1–A4): the logo and name on top,
// then a short list that shows what is saved; tap one row and only that opens in a popup with Save.
// app.saveCompany(patch) is the ONE way to change the company's details: the popups here, the first-day
// setup, "Business profile" and the GST sheet on a bill all go through it. The UPI ID has its own
// popup (upiQr.js), the logo its crop sheet (logoCropper.js).
import { badPhonesInList, INDIA } from '../../core/phone.js';
import { STORAGE_KEYS } from '../../data/storage.js';
import { el, btn, field, input, seg, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { slot3d } from '../../ui/icons3d.js';
import { formatDocNo, getAccess, getCurrentRig, prefixTaken, visibleRigs } from '../../cloud/access.js';
import { openGstinSheet } from '../bill/gstGate.js';
import { openSampleBill } from '../onboarding/sampleBill.js';
import { openWorkAs, workAsText } from '../hire/workAs.js';
import { openUpiQr, upiKind } from './upiQr.js';

export const BILL_NOTES = [['Thank you !', 'Thank you !'], ['Thank you for your business!', 'Thank you for your business!'], ['Thank you ! Makers Of Green India !', 'Makers of Green India'], ['', 'No note']];
/** The ready quotation note in Tamil, for owners in Tamil Nadu (it was everybody's first note until v2.159.1). */
export const QUOTE_NOTE_TAMIL = '⚠️ மண் & பாறை கடினம் மற்றும் டீசல் விலைக்கு ஏற்ப இறுதி கட்டணம் மாறுபடலாம். • Prices subject to rock strata & depth.';
const oneLine = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
export const cleanBillPrefix = (v) => String(v ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
/** "+91 98427 12345, 04286 220011" → ["98427 12345", "04286 220011"] (the company's own country code left out). */
export const phoneParts = (phones, code = '+91') => String(phones || '').split(/\s*[,;/]\s*/).map((p) => p.trim()).filter(Boolean).map((p) => (p.startsWith(`${code} `) ? p.slice(code.length + 1) : p));

/** The company's own next numbers (its first rig). Another rig has its own letters and count. */
function nextNumbers(app) {
    const rig = getCurrentRig();
    if (!rig || rig.is_default) { app.getNextAutoDocNumber('INVOICE'); app.getNextAutoDocNumber('QUOTATION'); } // moves the counters past the saved bills
    const b = app.brand;
    return { bill: formatDocNo(b.billPrefix, b.nextBillSeq || 101, true), quote: formatDocNo(b.billPrefix, b.nextQuoteSeq || 101, false) };
}

/** What each row says: [key, picture, title, saved value ('' = nothing yet: "Add"), words when empty]. */
export function companyRows(app) {
    const b = app.brand || {};
    const next = nextNumbers(app);
    const upi = upiKind(b.upiId);
    return [
        ['name', 'building-2', 'Name and slogan', oneLine(b.companyName), 'Your business name'],
        ['work', 'rig', 'What do you do?', workAsText(app), ''],
        ['contact', 'phone-user', 'Phone and address', [phoneParts(b.phones, b.phoneCountryCode || '+91').join(', '), oneLine(b.address)].filter(Boolean).join(' · '), 'Customers call this number'],
        ['numbers', 'receipt', 'Bill numbers', `Next bill ${next.bill} · quotation ${next.quote}`, ''],
        ['gst', 'percent', 'GST number', oneLine(b.gstNumber), 'Only if you are registered'],
        ['upi', 'qr-code', 'UPI QR', upi === 'empty' ? '' : `${oneLine(b.upiId)}${upi === 'ok' ? '' : ' · QR not working'}`, 'Customers scan the bill and pay'],
        ['note', 'file-text', 'Note under the bill', app.getDocFooterTermsNote?.('INVOICE') || 'No note', '']
    ];
}

export function initCompanyPage(app) {
    if (!app || typeof document === 'undefined') return;

    app.saveCompany = (patch, { numbers = false } = {}) => {
        Object.assign(app.brand, patch);
        if (patch.phoneCountryCode) app.setDefaultCountryCode?.(patch.phoneCountryCode);
        app.tidyBrand(true);
        app.applyBrandToUI();
        if (numbers || 'billPrefix' in patch) app.syncAutoBillNumber?.(true);
        app.calculateAndRender?.();
        app.renderMenuTiles?.();
    };

    const OPEN = {
        name: () => openName(app), contact: () => openContact(app), numbers: () => openNumbers(app),
        gst: () => openGstinSheet(app, () => app.showToast?.('✅ GST number saved'), { edit: true }),
        work: () => openWorkAs(app), upi: () => openUpiQr(app), note: () => openNote(app)
    };
    app.openCompanyPart = (key) => OPEN[key]?.();

    app.renderCompanyPage = () => {
        const box = document.getElementById('companyRows');
        const view = document.getElementById('set-view-company');
        if (!box || !view || view.style.display === 'none') return;
        const b = app.brand || {};
        const row = (key, ic, title, value, empty, onclick) => el('button', { type: 'button', class: 'cp-row', 'data-row': key, onclick }, [
            slot3d('cp-ic', ic, 34), el('span', { class: 'cp-tx' }, [el('strong', { text: title }), el('small', { text: value || empty })]),
            value ? icon('chevron-right') : el('em', { class: 'cp-add', text: 'Add' })
        ]);
        const logo = el('button', { type: 'button', class: 'cp-logo', 'aria-label': b.logoDataUrl ? 'Change the logo' : 'Add your logo', onclick: () => openLogo(app) }, [
            el('img', { src: b.logoDataUrl || 'icon.svg', alt: '' }), el('span', { class: 'cp-pen', 'aria-hidden': 'true' }, [icon(b.logoDataUrl ? 'pencil' : 'plus')])
        ]);
        box.replaceChildren(
            el('div', { class: 'cp-hero' }, [logo, el('div', { class: 'cp-htx' }, [el('h2', { text: oneLine(b.companyName) || 'Your business' }), el('p', { text: b.logoDataUrl ? oneLine(b.tagline) || 'Tap the picture to change the logo' : 'Tap the picture to add your logo' })])]),
            el('div', { class: 'cp-list' }, companyRows(app).map(([k, ic, t, v, e]) => row(k, ic, t, v, e, OPEN[k]))),
            el('div', { class: 'cp-list' }, [row('see', 'image', 'See my bill', 'How it looks for the customer', '', () => openSampleBill(app))])
        );
        paintIcons();
    };
}

/** One popup with Save in the head. build(sheet) → { kids, save() → error text or nothing }. */
function form({ title, sub, ic, done, app }, build) {
    let part = null;
    const sheet = openSheet({ title, sub, ic, save: { onSave: () => {
        const err = part.save();
        if (err) { sheet.say(err); return; }
        sheet.close();
        app.showToast?.(done);
    } } });
    part = build(sheet);
    sheet.body.append(...part.kids.filter(Boolean));
    paintIcons();
    return sheet;
}

function openName(app) {
    return form({ app, title: 'Name and slogan', sub: 'On top of every bill', ic: 'building-2', done: '✅ Name saved' }, () => {
        const name = input('cpName', { type: 'text', maxlength: '80', value: app.brand.companyName || '', placeholder: 'e.g. Sri Murugan Borewells' });
        const line = input('cpSlogan', { type: 'text', maxlength: '120', value: app.brand.tagline || '', placeholder: 'e.g. Borewell drilling services' });
        return {
            kids: [el('div', { class: 'tt-card tt-form' }, [field('cpName', 'Business name', name), field('cpSlogan', 'Slogan (if you want one)', line)])],
            save: () => { if (!oneLine(name.value)) { name.focus(); return 'Enter your business name.'; } app.saveCompany({ companyName: oneLine(name.value), tagline: oneLine(line.value) }); }
        };
    });
}

function openContact(app) {
    return form({ app, title: 'Phone and address', sub: 'Printed on every bill', ic: 'phone-user', done: '✅ Phone and address saved' }, () => {
        const b = app.brand;
        const code0 = b.phoneCountryCode || app.defaultCountryCode || INDIA;
        const had = phoneParts(b.phones, code0);
        // Two boxes, and one more for every number saved before: none is lost.
        const boxes = Array.from({ length: Math.max(2, had.length) }, (_, i) => phoneBox({ defaultCountryCode: code0 }, `cpPhone${i + 1}`, { std: true, value: had[i] || '', placeholder: 'Phone number' }));
        // The first number's country is the business's own: new customers, staff and dealers start with it.
        const main = () => (boxes.find((x) => x.value) || boxes[0]).code;
        const hint = el('p', { class: 'cp-warn', 'aria-live': 'polite', hidden: true });
        const check = (final) => {
            const bad = boxes.flatMap((x) => badPhonesInList(x.input.value, x.code)).filter((x) => final || x.replace(/\D/g, '').length >= 10);
            hint.hidden = !bad.length;
            hint.textContent = bad.length ? `Check this number: ${bad.join(', ')}. A mobile has 10 digits starting 6, 7, 8 or 9; a landline starts with 0 (04286 220011).` : '';
        };
        boxes.forEach((x) => { x.onChange(() => check(false)); x.input.addEventListener('blur', () => check(true)); });
        const addr = input('cpAddress', { type: 'text', maxlength: '200', value: b.address || '', placeholder: 'e.g. 12, Main Road, Namakkal' });
        const web = input('cpWeb', { type: 'text', maxlength: '120', inputmode: 'url', autocapitalize: 'none', value: b.website || '', placeholder: 'www.yourcompany.com' });
        check(true);
        return {
            kids: [el('div', { class: 'tt-card tt-form' }, [
                ...boxes.map((x, i) => field(x.id, i === 0 ? 'Phone' : i === 1 ? 'Second phone (if you have)' : `Phone ${i + 1}`, x.el)), hint,
                field('cpAddress', 'Address', addr), field('cpWeb', 'Website (if you have)', web)
            ])],
            save: () => { const own = main(); app.saveCompany({ phoneCountryCode: own, phones: boxes.map((x) => oneLine(x.input.value) && (x.code === own ? oneLine(x.input.value) : `${x.code} ${oneLine(x.input.value)}`)).filter(Boolean).join(', '), address: oneLine(addr.value), website: oneLine(web.value) }); }
        };
    });
}

function openNumbers(app) {
    return form({ app, title: 'Bill numbers', sub: 'Only new bills change', ic: 'receipt', done: '✅ Bill numbers saved' }, () => {
        const b = app.brand;
        nextNumbers(app); // the counters are now the real next numbers
        const was = { bill: b.nextBillSeq || 101, quote: b.nextQuoteSeq || 101 };
        const pre = input('cpPrefix', { type: 'text', maxlength: '6', autocapitalize: 'characters', value: b.billPrefix || '', placeholder: 'e.g. SM' });
        const bill = input('cpNextBill', { type: 'number', maxlength: '7', inputmode: 'numeric', min: '1', step: '1', value: String(was.bill) });
        const quote = input('cpNextQuote', { type: 'number', maxlength: '7', inputmode: 'numeric', min: '1', step: '1', value: String(was.quote) });
        const show = el('p', { class: 'cp-see', 'aria-live': 'polite' });
        const num = (x) => { const n = Number(x.value); return Number.isInteger(n) && n >= 1 && n <= 9999999 ? n : 0; };
        const paint = () => {
            const up = cleanBillPrefix(pre.value);
            if (pre.value !== up) pre.value = up;
            show.replaceChildren('Your next bill: ', el('strong', { text: num(bill) ? formatDocNo(up, num(bill), true) : '—' }), el('br'), 'Your next quotation: ', el('strong', { text: num(quote) ? formatDocNo(up, num(quote), false) : '—' }));
        };
        [pre, bill, quote].forEach((x) => x.addEventListener('input', paint));
        paint();
        return {
            kids: [el('div', { class: 'tt-card tt-form' }, [field('cpPrefix', 'Letters in front (if you want)', pre), el('div', { class: 'tt-fields is-half' }, [field('cpNextBill', 'Next bill', bill), field('cpNextQuote', 'Next quotation', quote)])]), show,
                el('p', { class: 'tt-note' }, [icon('info'), el('span', { text: `Old bills keep their number. A number already used is never given again.${visibleRigs().length > 1 ? ' Your other rigs count their own bills.' : ''}` })])],
            save: () => {
                if (!num(bill)) { bill.focus(); return 'Enter the next bill number (1 or more).'; }
                if (!num(quote)) { quote.focus(); return 'Enter the next quotation number (1 or more).'; }
                const taken = prefixTaken(cleanBillPrefix(pre.value), { except: (getAccess()?.rigs || []).find((r) => r.is_default)?.id });
                if (taken) { pre.focus(); return taken; }
                app.saveCompany({ billPrefix: cleanBillPrefix(pre.value), nextBillSeq: num(bill), nextQuoteSeq: num(quote) }, { numbers: true });
                // The cloud keeps the count for every phone: tell it only what was changed here.
                const cloud = [num(bill) !== was.bill && ['INVOICE', num(bill)], num(quote) !== was.quote && ['QUOTATION', num(quote)]].filter(Boolean);
                if (cloud.length) import('../../cloud/sync.js').then((m) => cloud.forEach(([t, n]) => m.setStartNumber(t, n))).catch(() => { /* offline */ });
            }
        };
    });
}

function openNote(app) {
    return form({ app, title: 'Note under the bill', sub: 'Bill and quotation have their own', ic: 'file-text', done: '✅ Note saved' }, () => {
        const text = { bill: app.getDocFooterTermsNote('INVOICE'), quote: app.getDocFooterTermsNote('QUOTATION') };
        let doc = 'bill';
        const box = el('textarea', { id: 'cpNote', class: 'tt-input cp-area', rows: '3', maxlength: '300', placeholder: 'Leave it empty for no note' });
        const chips = el('div', { class: 'cp-chips' });
        const see = el('p', { class: 'cp-see is-mid' });
        const ready = () => (doc === 'bill' ? BILL_NOTES : [[app.defaultBrand.termsNote, 'Price can change (ready note)'], [QUOTE_NOTE_TAMIL, 'The same in Tamil'], ['', 'No note']]);
        const paint = () => {
            text[doc] = oneLine(box.value);
            chips.replaceChildren(...ready().map(([v, t]) => el('button', { type: 'button', class: text[doc] === v ? 'is-on' : '', 'aria-pressed': String(text[doc] === v), text: t, onclick: () => { box.value = v; box.dispatchEvent(new Event('input', { bubbles: true })); } })));
            see.replaceChildren(doc === 'bill' ? 'Balance ₹18,500' : 'Quotation total ₹75,000', el('br'), el('strong', { text: text[doc] || 'Nothing is printed here' }));
        };
        const show = () => { box.value = text[doc]; paint(); };
        box.addEventListener('input', paint);
        show();
        return {
            kids: [seg('cpNoteDoc', [{ key: 'bill', label: 'Final bill' }, { key: 'quote', label: 'Quotation' }], doc, (k) => { doc = k; show(); }),
                el('div', { class: 'tt-card tt-form' }, [field('cpNote', 'Note', box), chips]), see],
            save: () => { app.saveCompany({ finalBillTermsNote: text.bill, termsNote: text.quote }); }
        };
    });
}

/** No logo yet: pick a picture at once. Else: another picture, fit it again, or take it off. */
function openLogo(app) {
    const pick = () => document.getElementById('logoFileInput')?.click();
    if (!app.brand.logoDataUrl) { pick(); return null; }
    const sheet = openSheet({ title: 'Your logo', sub: 'On your bills and on top of the app', ic: 'image' });
    const go = (fn) => () => { sheet.close(); fn(); };
    const put = (url) => { app.brand.logoDataUrl = url; app.saveToStorage(STORAGE_KEYS.brand, app.brand); app.applyBrandToUI(); };
    sheet.body.append(
        el('div', { class: 'tt-card cp-big' }, [el('img', { src: app.brand.logoDataUrl, alt: 'Your logo' })]),
        btn('Choose another picture', { kind: 'pri', ic: 'image', cls: 'tt-wide', onclick: go(pick) }),
        btn('Fit it again', { ic: 'crop', cls: 'tt-wide', onclick: go(() => app.openLogoCrop()) }),
        btn('Remove the logo', { kind: 'danger', ic: 'trash-2', cls: 'tt-wide', onclick: go(() => {
            const prev = app.brand.logoDataUrl;
            app.confirmDeleteModal({
                title: 'Remove the logo?', itemLabel: `${app.brand.companyName || 'Company'} logo`, message: 'Your bills will show only the name.',
                onConfirm: () => { put(''); app.showDoneToast('Logo removed', () => put(prev)); }
            });
        }) })
    );
    paintIcons();
    return sheet;
}
