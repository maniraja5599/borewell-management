// "Bought from" (owner, 22 Dec 2026, canvas L6): one line with the shop's number and what we owe; tap =
// every shop with a search box, and Add dealer. The same line for pipes, bits, hammers and items.
// dealerForm = the one form for a dealer (Add dealer, Change details).
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { inr, dayMon, pickFrom } from '../../ui/ledger.js';
import { initials, nameColor } from '../tools/buyMath.js';
import { KIND_WORDS, cleanName, findBook } from './dealerMath.js';
import { booksNow, dealerMoney, seesAll, saveDealer } from './dealerStore.js';

export const dealerPic = (name) => el('span', { class: 'lg-ini', 'aria-hidden': 'true', style: `background:${nameColor(name)}`, text: initials(name) });
export const phoneText = (p) => { const s = String(p || ''); return /^\d{10}$/.test(s) ? `${s.slice(0, 5)} ${s.slice(5)}` : s; };
/** "Bits, hammers". */
export const kindsText = (b) => { const t = b.kinds.slice(0, 3).map((k) => KIND_WORDS[k]?.[1] || k).join(', '); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; };

/** Add a dealer, or change one (book). onSaved(dealer). */
export function openDealerForm(app, { book = null, name = '', onSaved } = {}) {
    const rec = book?.rec || null;
    const sheet = openSheet({ title: book ? 'Dealer details' : 'Add dealer', sub: 'Only the name is a must', ic: 'store', save: { head: false, onSave: () => save() } });
    const nameIn = input('dlName', { type: 'text', maxlength: '60', value: book?.name || name, placeholder: 'e.g. Sri Balaji Drilling Tools' });
    const phone = input('dlPhone', { type: 'tel', inputmode: 'tel', maxlength: '16', value: book?.phone || '', placeholder: '10-digit mobile' });
    const place = input('dlPlace', { type: 'text', maxlength: '160', value: rec?.place || '', placeholder: 'e.g. Omalur Road, Salem' });
    const gst = input('dlGst', { type: 'text', maxlength: '15', autocapitalize: 'characters', value: rec?.gst || '', placeholder: 'If they give a GST bill' });
    const old = input('dlOld', { type: 'number', inputmode: 'numeric', min: '0', step: '1', value: rec?.opening?.amount ? String(rec.opening.amount) : '', placeholder: 'What you owed before the app' });
    const showOld = dealerMoney() && seesAll();
    function save() {
        const r = saveDealer(app, { name: nameIn.value, phone: phone.value, place: place.value, gst: gst.value, opening: showOld ? old.value : rec?.opening?.amount || '' }, book);
        if (r.error) { sheet.say(r.error); return; }
        sheet.close();
        onSaved?.(r.dealer);
    }
    sheet.body.append(...[
        field('dlName', 'Dealer / shop name *', nameIn), field('dlPhone', 'Mobile number', phone),
        el('p', { class: 'lg-hint', text: 'With the number you can call them in one tap.' }),
        field('dlPlace', 'Place / address', place), field('dlGst', 'GST number', gst),
        showOld ? field('dlOld', 'Old balance to pay (₹)', old, 'Only what you owed before you started adding their bills here.') : null,
        btn('Save dealer', { kind: 'pri', ic: 'check', cls: 'lg-wide', onclick: save })
    ].filter(Boolean));
    paintIcons();
    if (!book) setTimeout(() => nameIn.focus(), 80);
    return sheet;
}

/** The line. value() = the shop's name now ('' = not chosen). onChange(name) after a new choice. */
export function dealerLine(app, { value = '', onChange } = {}) {
    let name = cleanName(value);
    const box = el('button', { type: 'button', class: 'lg-from', 'aria-haspopup': 'dialog', onclick: () => open() });
    function paint() {
        const b = name ? findBook(booksNow(app), name) : null;
        if (b) name = b.name;
        const sub = !name ? 'Shop or dealer. You can also leave it empty.' : [phoneText(b?.phone), dealerMoney() ? (b?.due ? `to pay ${inr(b.due)}` : 'nothing to pay') : ''].filter(Boolean).join(' · ') || 'Tap to change';
        box.replaceChildren(name ? dealerPic(name) : el('span', { class: 'lg-ini is-new' }, [icon('store')]), el('span', { class: 'lg-dtx' }, [el('strong', { text: name || 'Choose who you bought from' }), el('small', { text: sub })]), icon('chevron-down'));
        box.setAttribute('aria-label', `Bought from ${name || 'not chosen'}. Tap to change.`);
        paintIcons();
    }
    const set = (n) => { name = cleanName(n); paint(); onChange?.(name); };
    function open() {
        const books = booksNow(app).sort((a, b) => b.last.localeCompare(a.last) || a.name.localeCompare(b.name));
        const now = name ? findBook(books, name)?.key : null;
        pickFrom({
            title: 'Bought from', sub: books.length ? `${books.length} dealer${books.length === 1 ? '' : 's'}` : 'Add your first dealer', ic: 'store', value: now, find: 'Search dealer or mobile',
            options: books.map((b) => ({
                key: b.key, label: b.name, pic: dealerPic(b.name), find: `${b.phone} ${b.place} ${(b.rec?.names || []).join(' ')}`,
                sub: [kindsText(b), b.last ? `last ${dayMon(b.last)}` : ''].filter(Boolean).join(' · ') || phoneText(b.phone),
                end: dealerMoney() && b.due ? el('span', { class: 'lg-end' }, [el('strong', { class: 'is-owe', text: inr(b.due) }), el('small', { text: 'To pay' })]) : null
            })),
            onPick: (k) => set(books.find((b) => b.key === k)?.name || ''),
            extra: (sheet) => btn('Add dealer', { kind: 'soft', ic: 'plus', cls: 'lg-wide', onclick: () => openDealerForm(app, { onSaved: (d) => { sheet.close(); set(d.name); } }) })
        });
    }
    paint();
    return { el: box, value: () => name, set, refresh: paint, open };
}
