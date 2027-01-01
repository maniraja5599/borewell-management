// Buy a bit, a hammer or an OB hammer: one page for each (owner, 25 Dec 2026: "bit and hammer never in one place"; the
// OB hammer on its own since 30 Dec 2026), in the one order of all Buy pages (owner's pick A, 1 Jan 2027, stock/buyForm.js):
// brand → the number on the bit and the price → "One more bit" → shop → paid how → Save. The last brand, price and shop
// are filled in; the new size of a bit is a small button. After saving, a shop that sold the other one too: "Bought a
// hammer there too?" opens the other page with the shop, bill number and date.
//   openBuyBill(app, { kind: 'bit' | 'hammer' | 'ob', rigId, dealer, feet, onSaved, askRig, prefill, onOther, date, billNo, other })
// onOther(shop, typed, rigId) = opened from "What did you buy?": goes back to it, and what was typed is there again
// (draft) (owner, 29 Dec 2026). prefill = typed already in Work details.
// other: false = no "there too?" after saving. Logic: buyMath.js; how it is paid: cash/payPart.js.
import { STORAGE_KEYS, storage } from '../../data/storage.js';
import { rigById, visibleRigs } from '../../cloud/access.js';
import { rigPick } from '../../ui/rigPick.js';
import { el, btn, input, openSheet } from '../../ui/sheet.js';
import { icon, paintIcons } from '../../ui/icon.js';
import { svg3d } from '../../ui/icons3d.js';
import { payPart, savePurchase, newBuyId, canExpense, toolCat } from '../cash/payPart.js';
import { dealerNamesNow } from '../dealers/dealerStore.js';
import { card, lab, two, cell, rupeeBox, shopPick, dayBill, buyFoot, otherLink } from '../stock/buyForm.js';
import { picks } from '../../ui/picks.js';
import { KINDS, NEW_BIT_MM, aKind, knownBrands, shortName } from './toolsMath.js';
import { brandStats } from './toolLife.js';
import { suggestPrice, checkItem, makeBuy, billTotal, itemsText } from './buyMath.js';

const readTools = () => storage.getList(STORAGE_KEYS.tools) || [];
const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const pic = (kind, size = 40) => { const s = el('span', { class: 'bb-pic', 'aria-hidden': 'true' }); s.innerHTML = svg3d(KINDS[kind].art, size); return s; };
export { canExpense };
/** Shop names for the lists under a text box. */
export const dealersOf = (app) => dealerNamesNow(app);

export function openBuyBill(app, { kind = 'bit', rigId = null, dealer: startDealer = '', feet = {}, onSaved, askRig = false, prefill = null, onOther = null, date = '', billNo = '', other = true, draft: was = null } = {}) {
    const bit = kind === 'bit';
    const K = KINDS[kind];
    let items = was?.items || [];
    let done = false;
    let priceAuto = false; // the price in the box came from the last one, not from the person

    const day = dayBill({ id: 'bb', date: was?.date || date, billNo: was?.billNo || billNo });
    const billIn = day.textIn;
    const dateIn = day.dateIn;
    const from = shopPick(app, { value: was?.shop === '' ? null : was?.shop || startDealer, kind: K.tool, onChange: (n) => { dealer = n; if (priceAuto) fillPrice(); paintNow(); } });
    let dealer = from.value();
    const cashRigId = () => (rigId && rigId !== 'local' ? rigId : null);
    const brandIn = input('bbBrand', { type: 'text', maxlength: '60', placeholder: 'e.g. Mission' });
    const codeIn = input('bbCode', { type: 'text', maxlength: '40', placeholder: bit ? 'e.g. KB-1031' : 'Optional', autocapitalize: 'characters' });
    const priceIn = input('bbPrice', { 'data-money': '1', type: 'number', inputmode: 'numeric', min: '0', step: '1', placeholder: bit ? 'e.g. 9200' : kind === 'ob' ? 'e.g. 85000' : 'e.g. 48000' });
    const mmIn = input('bbMm', { type: 'number', inputmode: 'decimal', min: '50', max: '400', step: '0.5', value: String(NEW_BIT_MM['6.5']) });
    // Hidden from the eye, seen by the "Changes not saved" check: the items added so far.
    const itemsMark = el('input', { type: 'text', class: 'bb-mark', tabindex: '-1', 'aria-hidden': 'true', readonly: true, value: '0' });

    const sheet = openSheet({
        title: `Buy ${aKind(kind)}`, sub: !askRig && visibleRigs().length > 1 ? rigById(rigId)?.name || '' : '', ic: K.art,
        onBack: () => { if (!onOther) return false; toOther(); return true; },
        save: { text: 'Save', head: false, onSave: () => saveBill() } // one Save, at the bottom (owner, 19 Dec 2026)
    });

    sheet.body.closest('.tt-sheet').classList.add('is-buy');
    function toOther() { sheet.close(); onOther(dealer, { items, code: codeIn.value, brand: brandIn.value, mm: mmIn.value, price: priceAuto ? '' : priceIn.value, billNo: billIn.value, date: dateIn.value, shop: dealer, pay: pay.typed() }, rigId); }

    const brandNow = () => brandIn.value.replace(/\s+/g, ' ').trim();
    /** The last price of this brand, from this shop first. */
    function fillPrice() {
        const p = brandNow() ? suggestPrice(readTools(), { kind, brand: brandNow(), dealer }) : null;
        if (!priceIn.value || priceAuto) { priceIn.value = p ? String(p) : ''; priceAuto = Boolean(p); }
    }
    /** Is something in the boxes that belongs to the purchase? The first one always; "one more" only once it is typed. */
    let more = false; // "One more hammer" was tapped: a hammer needs no number to count
    const typed = () => Boolean(codeIn.value.trim() || (!bit && more));
    let taken = false; // saving: what is in the boxes is in the list already, never counted twice
    const counts = () => !taken && (!items.length || typed());
    const draft = () => ({ tool: K.tool, size: K.size, brand: brandNow(), code: codeIn.value, newMm: bit ? mmIn.value : null, price: priceIn.value });
    const total = () => billTotal(items) + (counts() ? billTotal([draft()]) : 0);
    const count = () => items.length + (counts() ? 1 : 0);

    function setBrand(b) { brandIn.value = b; fillPrice(); paintNow(); }
    priceIn.addEventListener('input', () => { priceAuto = false; paintNow(); });
    brandIn.addEventListener('input', () => paintNow());
    brandIn.addEventListener('change', () => { fillPrice(); paintNow(); });
    codeIn.addEventListener('input', () => paintNow());

    function itemRow(x, i) {
        const name = bit ? `Bit ${x.code}` : `${K.name} ${x.brand}`;
        const sub = [bit ? x.brand : '', bit ? `${x.newMm || NEW_BIT_MM['6.5']} mm` : x.code ? `No. ${x.code}` : ''].filter(Boolean).join(' · ');
        return el('div', { class: 'bb-it' }, [
            pic(kind, 32),
            el('span', { class: 'bb-it-t' }, [el('b', { text: name }), sub ? el('small', { text: sub }) : null]),
            el('strong', { class: 'bb-it-p', text: x.price ? inr(x.price) : '—' }),
            el('button', { type: 'button', class: 'bb-x', 'aria-label': `Remove ${name}`, onclick: () => { items.splice(i, 1); markChanged(); render(); } }, [icon('x')])
        ]);
    }
    const markChanged = () => { itemsMark.value = String(items.length); sheet.body.dispatchEvent(new Event('input', { bubbles: true })); };

    const info = el('p', { class: 'by-after' });
    let newBrand = false; // "+ New" was tapped: the box to type a brand
    const brandRow = picks('brand', [], '', (b) => { newBrand = false; setBrand(b); }, { label: 'Brand' });
    const brandBox = el('div', { class: 'by-new' }, [brandIn]);
    const mmBox = el('div', { class: 'by-new', hidden: true }, [cell('New size (mm)', mmIn, 'bbMm')]);
    const mmText = el('b');
    const mmBtn = el('button', { type: 'button', class: 'by-chip', onclick: () => { mmBox.hidden = !mmBox.hidden; mmBtn.classList.toggle('is-on', !mmBox.hidden); if (!mmBox.hidden) mmIn.focus(); } }, [mmText]);
    mmIn.addEventListener('input', () => paintNow());
    const pay = payPart(app, { id: 'bb', total, dealer: () => dealer, rig: cashRigId, onChange: () => paintNow() });
    pay.set(was?.pay);
    const foot = buyFoot({ cls: 'bb-go', onSave: () => saveBill() });
    const moreBtn = el('button', { type: 'button', class: 'by-chip is-soft bb-more', onclick: () => addItem() }, [el('b', { text: `+ One more ${K.one}` })]);

    /** What follows the boxes while typing: nothing is drawn again, the keyboard stays open. */
    function paintNow() {
        const b = brandNow().toLowerCase();
        const st = b ? brandStats(readTools(), feet, kind).find((s) => s.brand.toLowerCase() === b) : null;
        const last = b ? suggestPrice(readTools(), { kind, brand: brandNow(), dealer }) : null;
        info.textContent = [last ? `Last one ${inr(last)}` : '', st ? `${brandNow()} lasts ${st.avgFt.toLocaleString('en-IN')} ft` : ''].filter(Boolean).join(', ') || (kind === 'ob' ? 'Drills the casing pipe feet' : kind === 'hammer' ? 'Drills the bore below the casing pipe' : '');
        info.hidden = !info.textContent;
        const brands = knownBrands(readTools(), kind).slice(0, 5);
        if (!brands.some((x) => x.toLowerCase() === b) && b) newBrand = true;
        brandBox.hidden = !newBrand && brands.length > 0;
        brandRow.el.hidden = !brands.length;
        brandRow.set([...brands.map((x) => ({ key: x, label: x })), { key: '+', label: '+ New', more: () => { newBrand = true; brandIn.value = ''; paintNow(); brandIn.focus(); } }], newBrand ? '' : brands.find((x) => x.toLowerCase() === b) || '');
        mmText.textContent = `New size ${mmIn.value || NEW_BIT_MM['6.5']} mm`;
        const t = total();
        pay.refresh();
        pay.el.hidden = !(t > 0);
        foot.set([itemsText(Array.from({ length: count() }, () => ({ tool: K.tool, size: K.size }))), t ? pay.text() : ''].filter(Boolean).join(', '), t || 'No price yet');
    }

    function render() {
        const rigs = visibleRigs();
        sheet.body.replaceChildren(...[
            askRig && rigs.length > 1 ? rigPick('bbRig', rigs.map((r) => ({ key: r.id, label: r.name })), rigId, (k) => { rigId = k; paintNow(); }, { title: 'For which rig?' }) : null,
            items.length ? el('div', { class: 'bb-its' }, items.map(itemRow)) : null,
            card([
                lab('Brand'), brandRow.el, brandBox,
                two(cell(bit ? 'Number on the bit' : 'Hammer number', codeIn, 'bbCode'), cell('Price', rupeeBox(priceIn), 'bbPrice')), info,
                el('div', { class: 'by-chips' }, bit ? [mmBtn, moreBtn] : [moreBtn]), bit ? mmBox : null
            ]),
            card([from.el, pay.el]), day.el, onOther ? otherLink(toOther) : null, foot.el, itemsMark
        ].filter(Boolean));
        paintNow();
        paintIcons();
    }

    /** The boxes → one checked item in the list. true = added. */
    function take() {
        const r = checkItem(draft(), { dealer, date: dateIn.value, rigId: rigId || 'local', tools: readTools(), items: items.map((x) => ({ ...x, status: 'active' })) });
        if (r.error) { sheet.say(r.error); return false; }
        const { tool, size: s, brand, code, newMm, price } = r.tool;
        items.push({ tool, size: s, brand, code, newMm, price });
        return true;
    }
    function addItem() {
        if (!take()) return;
        sheet.say('');
        codeIn.value = '';
        more = true;
        // The next one is mostly the same brand and price: only its number is typed.
        markChanged();
        render();
        codeIn.focus();
    }

    function saveBill() {
        if (done) return; // two quick taps = one bill
        const before = items.length;
        if (counts() && !take()) return;
        taken = true;
        const back = () => { taken = false; items.length = before; paintNow(); };
        const sum = billTotal(items);
        const buyId = newBuyId();
        const paid = sum > 0 ? pay.entries({ date: dateIn.value, note: `${dealer ? `${dealer} · ` : ''}${itemsText(items)}`, cat: toolCat({ [K.tool]: items.length }), buyId }) : { payLater: false, cash: [], text: '' };
        if (paid.error) { back(); sheet.say(paid.error); return; }
        const res = makeBuy({ dealer, date: dateIn.value, items, payLater: paid.payLater, billNo: billIn.value, buyId, rigId: rigId || 'local' }, { tools: readTools() });
        if (res.error) { back(); sheet.say(res.error); return; }
        if (!savePurchase(app, STORAGE_KEYS.tools, res.tools, paid.cash)) { back(); sheet.say('Could not save. Nothing was saved, try again.'); return; }
        done = true;
        setTimeout(() => {
            window.dispatchEvent(new CustomEvent('drillrig:tool-saved'));
            window.dispatchEvent(new CustomEvent('drillrig:tools-changed'));
            window.dispatchEvent(new CustomEvent('drillrig:stock-changed'));
        }, 0);
        sheet.close();
        onSaved?.(res);
        if (other && dealer) thereToo({ what: items.length === 1 ? shortName(items[0]) : itemsText(items), sum, text: paid.text });
        else app?.showToast?.(`✅ ${itemsText(items)} saved · ${paid.text || inr(sum)}`);
    }

    /** "Bit saved. Bought a hammer there too?" */
    function thereToo({ what, sum, text }) {
        const next = bit ? 'hammer' : 'bit';
        const s = openSheet({ title: `${items.length > 1 ? K.page : K.name} saved`, sub: [what, sum ? inr(sum) : '', dealer].filter(Boolean).join(' · '), ic: K.art });
        s.body.append(...[
            text ? el('p', { class: 'lg-hint bb-done', text }) : null,
            el('button', { type: 'button', class: 'bb-too', onclick: () => { s.close(); openBuyBill(app, { kind: next, rigId, dealer, feet, date: dateIn.value, billNo: billIn.value, onSaved, other: false }); } }, [
                pic(next), el('span', { class: 'bb-it-t' }, [el('b', { text: `Bought ${aKind(next)} there too?` }), el('small', { text: 'Shop, bill no. and date are filled in' })]), el('span', { class: 'bb-too-go', text: 'Add' })
            ]),
            btn('Done', { kind: 'pri', cls: 'tt-wide', onclick: () => s.close() })
        ].filter(Boolean));
        paintIcons();
    }

    const typedNow = was || prefill;
    codeIn.value = typedNow?.code || '';
    if (typedNow?.mm) mmIn.value = typedNow.mm;
    brandIn.value = typedNow?.brand?.trim() || knownBrands(readTools(), kind)[0] || '';
    if (typedNow?.price) priceIn.value = typedNow.price; else fillPrice();
    if (items.length) itemsMark.value = String(items.length);
    render();
    if (bit && !codeIn.value) setTimeout(() => codeIn.focus(), 60);
    return sheet;
}
