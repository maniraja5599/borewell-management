// "Bought from" (owner, 22 Dec 2026, canvas L6): one line with the shop's number and what we owe; tap =
// every shop with a search box, and Add dealer. The same line for pipes, bits, hammers and items.
// dealerForm = the one form for a dealer (Add dealer, Change details).
import { el, btn, field, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { inr, pickFrom } from '../../ui/ledger.js';
import { has3d, svg3d } from '../../ui/icons3d.js';
import { phoneBox } from '../../ui/phoneBox.js';
import { showMobile } from '../../core/phone.js';
import { DEALER_KINDS, cleanName, findBook, usedText } from './dealerMath.js';
import { booksNow, dealerMoney, seesAll, saveDealer } from './dealerStore.js';

/** A dealer's picture = what is bought from them most (one picture per thing), a shop when not known. */
export function dealerPic(b, cls = 'lg-ini') {
    const ic = DEALER_KINDS.find((k) => k.key === b?.most)?.ic || 'store';
    const s = el('span', { class: `${cls} is-pic`, 'aria-hidden': 'true' });
    if (has3d(ic)) s.innerHTML = svg3d(ic, 28);
    return s;
}
/** "Pipes · Diesel". */
export const kindsText = (b) => DEALER_KINDS.filter((k) => b.sells.includes(k.key)).map((k) => k.label).join(' · ');
/** "Pipes · 2 days ago" under a dealer's name. */
export const dealerSub = (b) => [kindsText(b), usedText(b.last)].filter(Boolean).join(' · ') || showMobile(b.phone) || 'Nothing bought yet';

/** Add a dealer, or change one (book). onSaved(dealer). */
export function openDealerForm(app, { book = null, name = '', kind = '', onSaved } = {}) {
    const rec = book?.rec || null;
    const sheet = openSheet({ title: book ? 'Dealer details' : 'Add dealer', sub: 'Only the name is a must', ic: 'store', save: { onSave: () => save() } });
    const sells = new Set(book?.sells || (kind ? [kind] : []));
    // The marks sit in a hidden box too, so closing after a change asks "Save your changes?".
    const sellsBox = el('input', { type: 'hidden', id: 'dlSells', value: [...sells].join(',') });
    const kinds = el('div', { class: 'dk-pick', role: 'group', 'aria-label': 'What do you buy from them?' }, DEALER_KINDS.map((k) => {
        const b = el('button', { type: 'button', class: sells.has(k.key) ? 'is-on' : '', 'aria-pressed': String(sells.has(k.key)), 'data-kind': k.key, onclick: () => {
            if (sells.has(k.key)) sells.delete(k.key); else sells.add(k.key);
            b.classList.toggle('is-on', sells.has(k.key));
            b.setAttribute('aria-pressed', String(sells.has(k.key)));
            sellsBox.value = [...sells].join(',');
            sellsBox.dispatchEvent(new Event('change', { bubbles: true }));
        } }, []);
        b.innerHTML = svg3d(k.ic, 30);
        b.append(el('span', { text: k.label }));
        return b;
    }));
    const nameIn = input('dlName', { type: 'text', maxlength: '60', value: book?.name || name, placeholder: 'e.g. Sri Balaji Drilling Tools' });
    const phone = phoneBox(app, 'dlPhone', { value: book?.phone || '', placeholder: '10-digit mobile' });
    const place = input('dlPlace', { type: 'text', maxlength: '160', value: rec?.place || '', placeholder: 'e.g. Omalur Road, Salem' });
    const gst = input('dlGst', { type: 'text', maxlength: '15', autocapitalize: 'characters', value: rec?.gst || '', placeholder: 'If they give a GST bill' });
    const old = input('dlOld', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', value: rec?.opening?.amount ? String(rec.opening.amount) : '', placeholder: 'What you owed before the app' });
    const showOld = dealerMoney() && seesAll();
    function save() {
        const r = saveDealer(app, { name: nameIn.value, phone: phone.value, place: place.value, gst: gst.value, sells: [...sells], opening: showOld ? old.value : rec?.opening?.amount || '' }, book);
        if (r.error) { sheet.say(r.error); return; }
        sheet.close();
        onSaved?.(r.dealer);
    }
    sheet.body.append(...[
        field('dlName', 'Dealer / shop name *', nameIn),
        el('div', {}, [el('span', { class: 'lg-lab', text: 'What do you buy from them?' }), kinds, el('p', { class: 'lg-hint', text: 'You can choose more than one.' }), sellsBox]),
        field('dlPhone', 'Mobile number', phone.el),
        el('p', { class: 'lg-hint', text: 'With the number you can call them in one tap.' }),
        field('dlPlace', 'Place / address', place), field('dlGst', 'GST number', gst),
        showOld ? field('dlOld', 'Old balance to pay (₹)', old, 'Only what you owed before you started adding their bills here.') : null
    ].filter(Boolean));
    paintIcons();
    if (!book) setTimeout(() => nameIn.focus(), 80);
    return sheet;
}

/** Every shop with a search box, and Add dealer: also behind "All shops" on the Buy pages. onPick(name). */
export function openDealerList(app, { value = '', kind = '', onPick } = {}) {
    const name = cleanName(value);
    // Last used first; when buying pipes, the ones who sell pipes come before the others.
    const fits = (b) => (kind && b.sells.includes(kind) ? 0 : 1);
    const books = booksNow(app).filter((b) => !b.hidden || cleanName(b.name) === name).sort((a, b) => fits(a) - fits(b));
    return pickFrom({
        title: 'Bought from', sub: books.length ? `${books.length} dealer${books.length === 1 ? '' : 's'}` : 'Add your first dealer', ic: 'store', value: name ? findBook(books, name)?.key : null, find: 'Search dealer or mobile',
        options: books.map((b) => ({
            key: b.key, label: b.name, pic: dealerPic(b), find: `${b.phone} ${b.place} ${(b.rec?.names || []).join(' ')}`, group: fits(b) ? 'Others' : 'Last used',
            sub: dealerSub(b),
            end: dealerMoney() && b.due ? el('span', { class: 'lg-end' }, [el('strong', { class: 'is-owe', text: inr(b.due) }), el('small', { text: 'To pay' })]) : null
        })),
        onPick: (k) => onPick?.(books.find((b) => b.key === k)?.name || ''),
        extra: (sheet) => btn('Add dealer', { kind: 'soft', ic: 'plus', cls: 'lg-wide', onclick: () => openDealerForm(app, { kind, onSaved: (d) => { sheet.close(); onPick?.(d.name); } }) })
    });
}

/** The line. value() = the shop's name now ('' = not chosen). onChange(name) after a new choice. */
export function dealerLine(app, { value = '', kind = '', onChange } = {}) {
    let name = cleanName(value);
    const box = el('button', { type: 'button', class: 'lg-from', 'aria-haspopup': 'dialog', onclick: () => open() });
    function paint() {
        const b = name ? findBook(booksNow(app), name) : null;
        if (b) name = b.name;
        const sub = !name ? 'Shop or dealer. You can also leave it empty.' : [showMobile(b?.phone), dealerMoney() ? (b?.due ? `to pay ${inr(b.due)}` : 'nothing to pay') : ''].filter(Boolean).join(' · ') || 'Tap to change';
        box.replaceChildren(name ? dealerPic(b) : el('span', { class: 'lg-ini is-new' }, [icon('store')]), el('span', { class: 'lg-dtx' }, [el('strong', { text: name || 'Choose who you bought from' }), el('small', { text: sub })]), icon('chevron-down'));
        box.setAttribute('aria-label', `Bought from ${name || 'not chosen'}. Tap to change.`);
        paintIcons();
    }
    const set = (n) => { name = cleanName(n); paint(); onChange?.(name); };
    const open = () => openDealerList(app, { value: name, kind, onPick: set });
    paint();
    return { el: box, value: () => name, set, refresh: paint, open };
}
